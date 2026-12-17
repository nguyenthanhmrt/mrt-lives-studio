package com.mrt.livesstudio

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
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

class MainActivity : TauriActivity() {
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
