import https from 'node:https';
import os from 'node:os';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import selfsigned from 'selfsigned';

interface SignalingRoom {
  offer: unknown | null;
  answer: unknown | null;
  phoneCandidates: unknown[];
  pcCandidates: unknown[];
  updatedAt: number;
}

const rooms = new Map<string, SignalingRoom>();
let httpsServerStarted = false;
const PHONE_MIC_HTTPS_PORT = 5174;

function getOrCreateRoom(roomId: string): SignalingRoom {
  let r = rooms.get(roomId);
  if (!r) {
    r = {
      offer: null,
      answer: null,
      phoneCandidates: [],
      pcCandidates: [],
      updatedAt: Date.now(),
    };
    rooms.set(roomId, r);
  }
  r.updatedAt = Date.now();
  return r;
}

function getBestLanIp(): string {
  const nets = os.networkInterfaces();
  const candidates: { ip: string; score: number }[] = [];

  for (const [name, addrs] of Object.entries(nets)) {
    if (!addrs) continue;
    const lower = name.toLowerCase();
    for (const addr of addrs) {
      if (addr.family !== 'IPv4' || addr.internal) continue;
      if (addr.address.startsWith('169.254.')) continue; // link-local

      let score = 10;
      if (lower.includes('wi-fi') || lower.includes('wifi') || lower.includes('wlan')) score += 50;
      if (lower.includes('ethernet') && !lower.includes('vethernet')) score += 30;
      if (lower.includes('vethernet') || lower.includes('wsl') || lower.includes('tailscale')) {
        score -= 40;
      }
      if (addr.address.startsWith('192.168.')) score += 25;
      else if (addr.address.startsWith('10.')) score += 15;

      candidates.push({ ip: addr.address, score });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  return candidates[0]?.ip ?? '127.0.0.1';
}

function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk.toString();
    });
    req.on('end', () => {
      try {
        resolve(body ? (JSON.parse(body) as Record<string, unknown>) : {});
      } catch {
        resolve({});
      }
    });
    req.on('error', () => resolve({}));
  });
}

function handleSignalingRequest(req: IncomingMessage, res: ServerResponse): boolean {
  const reqUrl = req.url ?? '';
  if (!reqUrl.startsWith('/api/phone-mic')) return false;

  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return true;
  }

  const url = new URL(reqUrl, 'http://localhost');
  const pathname = url.pathname;
  const roomId = (url.searchParams.get('room') ?? 'MRT1').toUpperCase();

  // 1. Info endpoint (LAN IP & HTTPS port)
  if (pathname === '/api/phone-mic/info') {
    const lanIp = getBestLanIp();
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(
      JSON.stringify({
        lanIp,
        httpsPort: PHONE_MIC_HTTPS_PORT,
        baseUrl: `https://${lanIp}:${PHONE_MIC_HTTPS_PORT}/phone-mic`,
      })
    );
    return true;
  }

  // 2. Reset room (PC opens a fresh room)
  if (pathname === '/api/phone-mic/reset' && req.method === 'POST') {
    rooms.delete(roomId);
    getOrCreateRoom(roomId);
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ ok: true }));
    return true;
  }

  // 3. Phone posts WebRTC Offer
  if (pathname === '/api/phone-mic/offer' && req.method === 'POST') {
    void readJsonBody(req).then((body) => {
      const r = getOrCreateRoom(roomId);
      r.offer = body.offer ?? null;
      r.answer = null;
      r.phoneCandidates = [];
      r.pcCandidates = [];
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ ok: true }));
    });
    return true;
  }

  // 4. PC polls for Phone Offer + Phone ICE candidates
  if (pathname === '/api/phone-mic/pc-poll' && req.method === 'GET') {
    const r = getOrCreateRoom(roomId);
    const candidates = r.phoneCandidates.splice(0, r.phoneCandidates.length);
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ offer: r.offer, candidates }));
    return true;
  }

  // 5. PC posts WebRTC Answer
  if (pathname === '/api/phone-mic/answer' && req.method === 'POST') {
    void readJsonBody(req).then((body) => {
      const r = getOrCreateRoom(roomId);
      r.answer = body.answer ?? null;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ ok: true }));
    });
    return true;
  }

  // 6. Phone polls for PC Answer + PC ICE candidates
  if (pathname === '/api/phone-mic/phone-poll' && req.method === 'GET') {
    const r = getOrCreateRoom(roomId);
    const candidates = r.pcCandidates.splice(0, r.pcCandidates.length);
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ answer: r.answer, candidates }));
    return true;
  }

  // 7. Exchange ICE candidates
  if (pathname === '/api/phone-mic/ice' && req.method === 'POST') {
    void readJsonBody(req).then((body) => {
      const r = getOrCreateRoom(roomId);
      if (body.role === 'phone' && body.candidate) {
        r.phoneCandidates.push(body.candidate);
      } else if (body.role === 'pc' && body.candidate) {
        r.pcCandidates.push(body.candidate);
      }
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ ok: true }));
    });
    return true;
  }

  return false;
}

function renderPhoneMicHtml(roomId: string): string {
  return `<!doctype html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>MRT LIVES — Micro Điện Thoại Không Dây</title>
  <style>
    * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
    body {
      margin: 0; min-height: 100vh; font-family: system-ui, -apple-system, sans-serif;
      background: radial-gradient(circle at top, #131b2e 0%, #07090f 70%);
      color: #f4f4f5; display: flex; flex-direction: column; align-items: center;
      justify-content: space-between; padding: 24px 18px 32px;
    }
    .header { text-align: center; }
    .badge {
      display: inline-block; padding: 4px 12px; border-radius: 999px;
      background: rgba(6,182,212,0.18); border: 1px solid rgba(6,182,212,0.45);
      color: #38bdf8; font-size: 11px; font-weight: 800; letter-spacing: 0.08em;
    }
    h1 { margin: 10px 0 4px; font-size: 22px; font-weight: 800; }
    .sub { margin: 0; font-size: 12px; color: #94a3b8; }
    .mic-wrap { position: relative; display: flex; align-items: center; justify-content: center; margin: 28px 0; }
    .ring {
      position: absolute; width: 210px; height: 210px; border-radius: 50%;
      border: 2px solid rgba(6,182,212,0.35); transition: transform 0.08s ease;
    }
    .mic-btn {
      position: relative; z-index: 2; width: 170px; height: 170px; border-radius: 50%;
      border: 4px solid #334155; background: linear-gradient(145deg, #1e293b, #0f172a);
      color: #fff; font-size: 15px; font-weight: 800; cursor: pointer;
      display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px;
      box-shadow: 0 18px 40px rgba(0,0,0,0.6); transition: all 0.2s ease;
    }
    .mic-btn.live {
      border-color: #22d3ee; background: linear-gradient(145deg, #0891b2, #0e7490);
      box-shadow: 0 0 42px rgba(6,182,212,0.55);
    }
    .mic-btn.muted {
      border-color: #f43f5e; background: linear-gradient(145deg, #be123c, #881337);
    }
    .status {
      font-size: 13px; font-weight: 700; padding: 8px 16px; border-radius: 999px;
      background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.1);
      text-align: center;
    }
    .card {
      width: 100%; max-width: 360px; background: rgba(15,23,42,0.75);
      border: 1px solid rgba(255,255,255,0.1); border-radius: 20px; padding: 16px;
      display: flex; flex-direction: column; gap: 14px;
    }
    .row { display: flex; justify-content: space-between; align-items: center; font-size: 13px; }
    input[type=range] { width: 100%; accent-color: #06b6d4; }
    .btn-row { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .small-btn {
      padding: 12px; border-radius: 14px; border: 1px solid rgba(255,255,255,0.12);
      background: rgba(255,255,255,0.07); color: #fff; font-weight: 700; font-size: 13px; cursor: pointer;
    }
    .small-btn.danger { background: rgba(244,63,94,0.2); border-color: rgba(244,63,94,0.45); color: #fda4af; }
  </style>
</head>
<body>
  <div class="header">
    <span class="badge">MRT LIVES STUDIO • PHÒNG ${roomId}</span>
    <h1>Micro Điện Thoại Không Dây</h1>
    <p class="sub">Truyền giọng hát trực tiếp qua Wi-Fi vào Vang Số & Auto-Tune trên PC</p>
  </div>

  <div class="mic-wrap">
    <div id="ring" class="ring"></div>
    <button id="micBtn" class="mic-btn">
      <span style="font-size:40px">🎤</span>
      <span id="micLabel">BẤM ĐỂ KẾT NỐI</span>
    </button>
  </div>

  <div id="status" class="status">Sẵn sàng — Bấm nút Micro ở trên để hát</div>

  <div class="card">
    <div>
      <div class="row"><span>Độ nhạy Micro điện thoại</span><strong id="gainTxt">120%</strong></div>
      <input id="gainSlider" type="range" min="0.4" max="2.2" step="0.05" value="1.2" />
    </div>
    <div class="btn-row">
      <button id="muteBtn" class="small-btn" disabled>Tắt tiếng (Mute)</button>
      <button id="stopBtn" class="small-btn danger" disabled>Ngắt kết nối</button>
    </div>
  </div>

  <script>
    const ROOM = ${JSON.stringify(roomId)};
    const micBtn = document.getElementById('micBtn');
    const micLabel = document.getElementById('micLabel');
    const statusEl = document.getElementById('status');
    const ringEl = document.getElementById('ring');
    const gainSlider = document.getElementById('gainSlider');
    const gainTxt = document.getElementById('gainTxt');
    const muteBtn = document.getElementById('muteBtn');
    const stopBtn = document.getElementById('stopBtn');

    let pc = null, stream = null, audioCtx = null, gainNode = null, pollTimer = null, rafId = 0;
    let connected = false, muted = false;

    gainSlider.addEventListener('input', () => {
      const v = Number(gainSlider.value);
      gainTxt.textContent = Math.round(v * 100) + '%';
      if (gainNode) gainNode.gain.value = muted ? 0 : v;
    });

    async function connectMic() {
      try {
        statusEl.textContent = 'Đang xin quyền Micro điện thoại...';
        stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
        });

        // Pre-gain & live level meter on phone
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        const src = audioCtx.createMediaStreamSource(stream);
        gainNode = audioCtx.createGain();
        gainNode.gain.value = Number(gainSlider.value);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 256;
        const dest = audioCtx.createMediaStreamDestination();
        src.connect(gainNode);
        gainNode.connect(analyser);
        gainNode.connect(dest);

        const data = new Float32Array(analyser.fftSize);
        const meterLoop = () => {
          analyser.getFloatTimeDomainData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) sum += data[i] * data[i];
          const rms = Math.sqrt(sum / data.length);
          const scale = 1 + Math.min(0.42, rms * 2.4);
          ringEl.style.transform = 'scale(' + scale.toFixed(3) + ')';
          rafId = requestAnimationFrame(meterLoop);
        };
        meterLoop();

        statusEl.textContent = 'Đang bắt tay WebRTC với PC...';
        pc = new RTCPeerConnection({ iceServers: [] });
        dest.stream.getTracks().forEach((t) => pc.addTrack(t, dest.stream));

        pc.onicecandidate = (ev) => {
          if (ev.candidate) {
            fetch('/api/phone-mic/ice?room=' + encodeURIComponent(ROOM), {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ role: 'phone', candidate: ev.candidate })
            });
          }
        };

        pc.onconnectionstatechange = () => {
          if (pc.connectionState === 'connected') {
            connected = true;
            micBtn.classList.add('live');
            micLabel.textContent = 'ĐANG HÁT LIVE';
            statusEl.textContent = '✓ Đã kết nối Wi-Fi tới MRT LIVES STUDIO trên PC!';
            muteBtn.disabled = false;
            stopBtn.disabled = false;
          } else if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed') {
            statusEl.textContent = 'Mất kết nối — bấm lại nút Micro để nối lại';
            cleanup();
          }
        };

        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);

        await fetch('/api/phone-mic/offer?room=' + encodeURIComponent(ROOM), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ offer })
        });

        let answerSet = false;
        pollTimer = setInterval(async () => {
          try {
            const res = await fetch('/api/phone-mic/phone-poll?room=' + encodeURIComponent(ROOM));
            const msg = await res.json();
            if (!answerSet && msg.answer && pc) {
              answerSet = true;
              await pc.setRemoteDescription(new RTCSessionDescription(msg.answer));
            }
            if (Array.isArray(msg.candidates) && pc) {
              for (const c of msg.candidates) {
                await pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
              }
            }
          } catch {}
        }, 450);
      } catch (err) {
        statusEl.textContent = 'Lỗi Micro: ' + (err && err.message ? err.message : err);
        cleanup();
      }
    }

    function cleanup() {
      connected = false; muted = false;
      if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      if (pc) { pc.close(); pc = null; }
      if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; }
      if (audioCtx) { audioCtx.close().catch(() => {}); audioCtx = null; }
      micBtn.classList.remove('live', 'muted');
      micLabel.textContent = 'BẤM ĐỂ KẾT NỐI';
      ringEl.style.transform = 'scale(1)';
      muteBtn.disabled = true;
      stopBtn.disabled = true;
    }

    micBtn.addEventListener('click', () => {
      if (!connected) connectMic();
      else toggleMute();
    });

    function toggleMute() {
      muted = !muted;
      if (gainNode) gainNode.gain.value = muted ? 0 : Number(gainSlider.value);
      micBtn.classList.toggle('muted', muted);
      micLabel.textContent = muted ? 'ĐANG TẮT TIẾNG' : 'ĐANG HÁT LIVE';
      muteBtn.textContent = muted ? 'Mở tiếng lại' : 'Tắt tiếng (Mute)';
    }

    muteBtn.addEventListener('click', toggleMute);
    stopBtn.addEventListener('click', () => {
      cleanup();
      statusEl.textContent = 'Đã ngắt kết nối Micro điện thoại.';
    });
  </script>
</body>
</html>`;
}

export function phoneMicPlugin(): Plugin {
  return {
    name: 'mrt-phone-wireless-mic',
    configureServer(server) {
      // 1. Mount signaling API on PC Vite HTTP server (localhost:5173/api/phone-mic/*)
      server.middlewares.use((req, res, next) => {
        if (!handleSignalingRequest(req, res)) next();
      });

      // 2. Start companion HTTPS server on port 5174 so Android/iPhone browsers allow getUserMedia over LAN
      if (!httpsServerStarted) {
        httpsServerStarted = true;
        const lanIp = getBestLanIp();
        void selfsigned
          .generate([{ name: 'commonName', value: lanIp }], {
            algorithm: 'sha256',
            keySize: 2048,
            extensions: [
              {
                name: 'subjectAltName',
                altNames: [
                  { type: 7, ip: lanIp },
                  { type: 7, ip: '127.0.0.1' },
                  { type: 2, value: 'localhost' },
                ],
              },
            ],
          })
          .then((pems) => {
            const httpsServer = https.createServer(
              { key: pems.private, cert: pems.cert },
              (req, res) => {
                if (handleSignalingRequest(req, res)) return;
                const url = new URL(req.url ?? '/', 'https://localhost');
                if (url.pathname === '/' || url.pathname === '/phone-mic') {
                  const roomId = (url.searchParams.get('room') ?? 'MRT1').toUpperCase();
                  res.setHeader('Content-Type', 'text/html; charset=utf-8');
                  res.end(renderPhoneMicHtml(roomId));
                  return;
                }
                res.statusCode = 404;
                res.end('Not found');
              }
            );
            httpsServer.on('error', () => {
              // Port already bound during HMR reload — safe to ignore
            });
            httpsServer.listen(PHONE_MIC_HTTPS_PORT, '0.0.0.0', () => {
              console.log(
                `  ➜  Phone Wireless Mic (HTTPS): https://${lanIp}:${PHONE_MIC_HTTPS_PORT}/phone-mic`
              );
            });
          });
      }
    },
  };
}
