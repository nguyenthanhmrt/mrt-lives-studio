package com.mrt.livesstudio

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Process
import android.provider.Settings
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.activity.enableEdgeToEdge
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.atomic.AtomicBoolean

class MainActivity : TauriActivity() {
  private var nativeMic: AndroidNativeMic? = null

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)

    // Request Microphone runtime permission upfront so Karaoke & Wireless Mic work immediately
    if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
      ActivityCompat.requestPermissions(this, arrayOf(Manifest.permission.RECORD_AUDIO), 1001)
    }
  }

  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    webView.addJavascriptInterface(AndroidApkUpdater(this, webView), "MrtAndroidUpdater")
    val micBridge = AndroidNativeMic(this, webView)
    nativeMic = micBridge
    webView.addJavascriptInterface(micBridge, "MrtAndroidMic")
  }

  override fun onDestroy() {
    nativeMic?.stopCapture()
    super.onDestroy()
  }
}

/**
 * Native Android AudioRecord bridge exposed to WebView as `window.MrtAndroidMic`.
 * Bypasses Android WebView `getUserMedia` / `ScriptProcessorNode` limitations so both
 * on-device Karaoke/Recording and Wireless Phone-to-PC Mic work reliably on every Android phone.
 */
class AndroidNativeMic(
  private val activity: MainActivity,
  private val webView: WebView
) {
  private val running = AtomicBoolean(false)
  @Volatile private var recorder: AudioRecord? = null
  @Volatile private var workerThread: Thread? = null

  private fun emitStatus(state: String, message: String) {
    val safeMsg = message.replace("\\", "\\\\").replace("'", "\\'").replace("\n", " ")
    activity.runOnUiThread {
      webView.evaluateJavascript(
        "window.__onAndroidMicStatus && window.__onAndroidMicStatus('$state', '$safeMsg');",
        null
      )
    }
  }

  @JavascriptInterface
  fun isAvailable(): Boolean = true

  @JavascriptInterface
  fun hasPermission(): Boolean {
    return ContextCompat.checkSelfPermission(
      activity,
      Manifest.permission.RECORD_AUDIO
    ) == PackageManager.PERMISSION_GRANTED
  }

  @JavascriptInterface
  fun requestPermission() {
    activity.runOnUiThread {
      ActivityCompat.requestPermissions(
        activity,
        arrayOf(Manifest.permission.RECORD_AUDIO),
        1001
      )
    }
  }

  @JavascriptInterface
  fun startCapture(): String {
    if (!hasPermission()) {
      requestPermission()
      val msg = "Chưa có quyền Micro. Hãy bấm 'Cho phép' trên hộp thoại Android rồi bấm lại."
      emitStatus("permission", msg)
      return "PERMISSION_REQUIRED"
    }

    stopCapture()

    val candidateRates = intArrayOf(48000, 44100, 16000)
    val candidateSources = intArrayOf(
      MediaRecorder.AudioSource.MIC,
      MediaRecorder.AudioSource.DEFAULT
    )

    var created: AudioRecord? = null
    var activeRate = 48000

    outer@ for (source in candidateSources) {
      for (rate in candidateRates) {
        val minBuf = AudioRecord.getMinBufferSize(
          rate,
          AudioFormat.CHANNEL_IN_MONO,
          AudioFormat.ENCODING_PCM_16BIT
        )
        if (minBuf <= 0) continue
        val bufBytes = maxOf(minBuf * 2, 4096)
        try {
          val rec = AudioRecord(
            source,
            rate,
            AudioFormat.CHANNEL_IN_MONO,
            AudioFormat.ENCODING_PCM_16BIT,
            bufBytes
          )
          if (rec.state == AudioRecord.STATE_INITIALIZED) {
            created = rec
            activeRate = rate
            break@outer
          } else {
            rec.release()
          }
        } catch (_: SecurityException) {
          emitStatus("permission", "Android từ chối quyền Micro. Hãy vào Cài đặt -> Ứng dụng -> MRT LIVES STUDIO -> Quyền -> Micro.")
          return "PERMISSION_REQUIRED"
        } catch (_: Exception) {
          // Try next rate/source
        }
      }
    }

    val activeRecorder = created
    if (activeRecorder == null) {
      val msg = "Không khởi tạo được phần cứng Micro Android (AudioRecord). Kiểm tra xem ứng dụng khác có đang chiếm Micro không."
      emitStatus("error", msg)
      return "INIT_FAILED"
    }

    recorder = activeRecorder
    running.set(true)

    try {
      activeRecorder.startRecording()
    } catch (e: Exception) {
      running.set(false)
      try { activeRecorder.release() } catch (_: Exception) {}
      recorder = null
      val msg = "Lỗi bật Micro Android: ${e.message ?: "Không xác định"}"
      emitStatus("error", msg)
      return "START_FAILED"
    }

    val t = Thread({
      Process.setThreadPriority(Process.THREAD_PRIORITY_AUDIO)
      val frameSamples = 1024
      val shortBuf = ShortArray(frameSamples)
      val byteBuf = ByteArray(frameSamples * 2)

      while (running.get()) {
        val read = try {
          activeRecorder.read(shortBuf, 0, frameSamples)
        } catch (_: Exception) {
          -1
        }
        if (read > 0) {
          val byteLen = read * 2
          ByteBuffer.wrap(byteBuf, 0, byteLen)
            .order(ByteOrder.LITTLE_ENDIAN)
            .asShortBuffer()
            .put(shortBuf, 0, read)
          val b64 = Base64.encodeToString(byteBuf, 0, byteLen, Base64.NO_WRAP)
          activity.runOnUiThread {
            webView.evaluateJavascript(
              "window.__onAndroidMicPcm && window.__onAndroidMicPcm('$b64', $activeRate);",
              null
            )
          }
        } else if (read < 0) {
          break
        }
      }

      try { activeRecorder.stop() } catch (_: Exception) {}
      try { activeRecorder.release() } catch (_: Exception) {}
    }, "MrtAndroidMicThread")

    workerThread = t
    t.start()
    emitStatus("started", "Micro Android native đang hoạt động (${activeRate}Hz)")
    return "OK:$activeRate"
  }

  @JavascriptInterface
  fun stopCapture() {
    running.set(false)
    val rec = recorder
    recorder = null
    if (rec != null) {
      try { rec.stop() } catch (_: Exception) {}
    }
    val t = workerThread
    workerThread = null
    if (t != null && t != Thread.currentThread()) {
      try { t.join(250) } catch (_: Exception) {}
    }
    emitStatus("stopped", "")
  }
}

class AndroidApkUpdater(
  private val activity: MainActivity,
  private val webView: WebView
) {
  private fun emitProgress(percent: Int, state: String, message: String) {
    val safeMsg = message.replace("\\", "\\\\").replace("'", "\\'").replace("\n", " ")
    activity.runOnUiThread {
      webView.evaluateJavascript(
        "window.__onAndroidUpdateProgress && window.__onAndroidUpdateProgress($percent, '$state', '$safeMsg');",
        null
      )
    }
  }

  @JavascriptInterface
  fun isAvailable(): Boolean = true

  @JavascriptInterface
  fun downloadAndInstall(apkUrl: String) {
    // Check Android 8+ install-unknown-apps permission first
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !activity.packageManager.canRequestPackageInstalls()) {
      emitProgress(0, "permission", "Hãy bật quyền 'Cho phép từ nguồn này' cho MRT LIVES STUDIO rồi bấm Cập nhật lại.")
      val intent = Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES).apply {
        data = Uri.parse("package:${activity.packageName}")
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      activity.startActivity(intent)
      return
    }

    Thread {
      try {
        emitProgress(2, "downloading", "Đang kết nối máy chủ GitHub...")
        var currentUrl = apkUrl
        var conn: HttpURLConnection
        var redirects = 0

        // Follow GitHub Release 302 redirects cleanly
        while (true) {
          conn = URL(currentUrl).openConnection() as HttpURLConnection
          conn.instanceFollowRedirects = false
          conn.connectTimeout = 15000
          conn.readTimeout = 30000
          conn.setRequestProperty("User-Agent", "MRT-LIVES-STUDIO-Android/1.0")
          val code = conn.responseCode
          if (code in 300..399 && redirects < 6) {
            val loc = conn.getHeaderField("Location") ?: break
            conn.disconnect()
            currentUrl = loc
            redirects++
          } else {
            break
          }
        }

        if (conn.responseCode !in 200..299) {
          emitProgress(0, "error", "Không tải được APK (HTTP ${conn.responseCode}).")
          conn.disconnect()
          return@Thread
        }

        val totalBytes = conn.contentLengthLong
        val outFile = File(activity.cacheDir, "mrt-lives-studio-update.apk")
        if (outFile.exists()) outFile.delete()

        conn.inputStream.use { input ->
          FileOutputStream(outFile).use { output ->
            val buf = ByteArray(16384)
            var downloaded = 0L
            var lastPct = -1
            while (true) {
              val read = input.read(buf)
              if (read <= 0) break
              output.write(buf, 0, read)
              downloaded += read
              val pct = if (totalBytes > 0) ((downloaded * 100) / totalBytes).toInt().coerceIn(1, 99) else 50
              if (pct != lastPct) {
                lastPct = pct
                val mb = String.format("%.1f", downloaded / 1048576.0)
                emitProgress(pct, "downloading", "Đang tải bản cập nhật... $pct% ($mb MB)")
              }
            }
          }
        }
        conn.disconnect()

        emitProgress(100, "installing", "Tải xong! Đang mở trình cài đặt Android...")

        val apkUri = FileProvider.getUriForFile(
          activity,
          "${activity.packageName}.fileprovider",
          outFile
        )
        val installIntent = Intent(Intent.ACTION_VIEW).apply {
          setDataAndType(apkUri, "application/vnd.android.package-archive")
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
          addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        activity.startActivity(installIntent)
      } catch (e: Exception) {
        emitProgress(0, "error", "Lỗi tải cập nhật: ${e.message ?: "Không xác định"}")
      }
    }.start()
  }
}
