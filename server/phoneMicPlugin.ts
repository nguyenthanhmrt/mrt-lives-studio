import https from 'node:https';
import os from 'node:os';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Duplex } from 'node:stream';
import type { Plugin } from 'vite';
import selfsigned from 'selfsigned';
import { WebSocketServer, WebSocket } from 'ws';

const PHONE_MIC_HTTPS_PORT = 5174;
let httpsServerStarted = false;

// Shared room map between HTTP :5173 (PC) and HTTPS :5174 (Phone Browser)
const pcSockets = new Map<string, WebSocket>();
const wss = new WebSocketServer({ noServer: true });

wss.on('connection', (ws: WebSocket, req: IncomingMessage) => {
  const url = new URL(req.url ?? '/ws-mic', 'http://localhost');
  const room = (url.searchParams.get('room') ?? 'MRT1').toUpperCase();
  const role = (url.searchParams.get('role') ?? 'phone').toLowerCase();

  if (role === 'pc') {
    pcSockets.set(room, ws);
    ws.send(JSON.stringify({ type: 'pc-listening', room }));
    ws.on('close', () => {
      if (pcSockets.get(room) === ws) pcSockets.delete(room);
    });
  } else {
    const notifyPc = (data: string | Buffer, isBinary = false) => {
      const target = pcSockets.get(room);
      if (target && target.readyState === WebSocket.OPEN) {
        target.send(data, { binary: isBinary });
      }
    };

    notifyPc(JSON.stringify({ type: 'phone-connected', room }), false);
    ws.send(JSON.stringify({ type: 'connected', room }));

    ws.on('message', (data, isBinary) => {
      if (isBinary) {
        notifyPc(data as Buffer, true);
      } else if (data.toString() === 'ping') {
        ws.send('pong');
      }
    });

    ws.on('close', () => {
      notifyPc(JSON.stringify({ type: 'phone-disconnected', room }), false);
    });
  }
});

function handleWsUpgrade(req: IncomingMessage, socket: Duplex, head: Buffer): boolean {
  if (!(req.url ?? '').startsWith('/ws-mic')) return false;
  wss.handleUpgrade(req, socket, head, (ws) => {
    wss.emit('connection', ws, req);
  });
  return true;
}

function getBestLanIp(): string {
  const nets = os.networkInterfaces();
  const candidates: { ip: string; score: number }[] = [];

  for (const [name, addrs] of Object.entries(nets)) {
    if (!addrs) continue;
    const lower = name.toLowerCase();
    for (const addr of addrs) {
      if (addr.family !== 'IPv4' || addr.internal) continue;
      if (addr.address.startsWith('169.254.')) continue;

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

function handleHttpRequest(req: IncomingMessage, res: ServerResponse): boolean {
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

  const pathname = new URL(reqUrl, 'http://localhost').pathname;
  if (pathname === '/api/phone-mic/ping') {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ ok: true, app: 'MRT LIVES STUDIO', protocol: 'ws-pcm' }));
    return true;
  }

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

  return false;
}

function renderPhoneMicHtml(roomId: string): string {
  return `<!doctype html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>MRT LIVES — Micro Không Dây PCM</title>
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
      color: #38bdf8; font-size: 11px; font-weight: 800;
    }
    h1 { margin: 10px 0 4px; font-size: 21px; font-weight: 800; }
    .sub { margin: 0; font-size: 12px; color: #94a3b8; }
    .mic-wrap { position: relative; display: flex; align-items: center; justify-content: center; margin: 24px 0; }
    .ring {
      position: absolute; width: 210px; height: 210px; border-radius: 50%;
      border: 2px solid rgba(6,182,212,0.4); transition: transform 0.08s ease;
    }
    .mic-btn {
      position: relative; z-index: 2; width: 170px; height: 170px; border-radius: 50%;
      border: 4px solid #334155; background: linear-gradient(145deg, #1e293b, #0f172a);
      color: #fff; font-size: 14px; font-weight: 800; cursor: pointer;
      display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px;
      box-shadow: 0 18px 40px rgba(0,0,0,0.6);
    }
    .mic-btn.live { border-color: #22d3ee; background: linear-gradient(145deg, #0891b2, #0e7490); box-shadow: 0 0 42px rgba(6,182,212,0.55); }
    .mic-btn.muted { border-color: #f43f5e; background: linear-gradient(145deg, #be123c, #881337); }
    .status { font-size: 13px; font-weight: 700; padding: 8px 16px; border-radius: 999px; background: rgba(255,255,255,0.06); text-align: center; }
    .card { width: 100%; max-width: 360px; background: rgba(15,23,42,0.75); border: 1px solid rgba(255,255,255,0.1); border-radius: 20px; padding: 16px; display: flex; flex-direction: column; gap: 14px; }
    .row { display: flex; justify-content: space-between; font-size: 13px; }
    input[type=range] { width: 100%; accent-color: #06b6d4; }
    .btn-row { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .small-btn { padding: 12px; border-radius: 14px; border: 1px solid rgba(255,255,255,0.12); background: rgba(255,255,255,0.07); color: #fff; font-weight: 700; font-size: 13px; cursor: pointer; }
    .small-btn.danger { background: rgba(244,63,94,0.2); border-color: rgba(244,63,94,0.45); color: #fda4af; }
  </style>
</head>
<body>
  <div class="header">
    <span class="badge">MRT LIVES • PCM LOW-LATENCY • PHÒNG ${roomId}</span>
    <h1>Micro Không Dây Siêu Ổn Định</h1>
    <p class="sub">Truyền âm thanh PCM trực tiếp 1 cổng WebSocket — không bị tường lửa chặn</p>
  </div>
  <div class="mic-wrap">
    <div id="ring" class="ring"></div>
    <button id="micBtn" class="mic-btn"><span style="font-size:40px">🎤</span><span id="micLabel">BẤM ĐỂ HÁT</span></button>
  </div>
  <div id="status" class="status">Sẵn sàng — Bấm nút Micro ở trên</div>
  <div class="card">
    <div><div class="row"><span>Độ nhạy Micro</span><strong id="gainTxt">130%</strong></div><input id="gainSlider" type="range" min="0.4" max="2.5" step="0.05" value="1.3" /></div>
    <div class="btn-row"><button id="muteBtn" class="small-btn" disabled>Tắt tiếng</button><button id="stopBtn" class="small-btn danger" disabled>Ngắt kết nối</button></div>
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
    let ws = null, stream = null, ctx = null, proc = null, gainVal = 1.3, muted = false, live = false;

    gainSlider.addEventListener('input', () => {
      gainVal = Number(gainSlider.value);
      gainTxt.textContent = Math.round(gainVal * 100) + '%';
    });

    async function start() {
      try {
        statusEl.textContent = 'Đang mở Micro điện thoại...';
        stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
        const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
        ws = new WebSocket(proto + '//' + location.host + '/ws-mic?room=' + encodeURIComponent(ROOM) + '&role=phone');
        ws.binaryType = 'arraybuffer';

        ws.onopen = () => {
          live = true;
          micBtn.classList.add('live');
          micLabel.textContent = 'ĐANG HÁT LIVE';
          statusEl.textContent = '✓ Đã kết nối PCM trực tiếp tới PC!';
          muteBtn.disabled = false;
          stopBtn.disabled = false;

          ctx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 48000, latencyHint: 'interactive' });
          const src = ctx.createMediaStreamSource(stream);
          proc = ctx.createScriptProcessor(512, 1, 1);
          proc.onaudioprocess = (ev) => {
            if (!ws || ws.readyState !== 1) return;
            const input = ev.inputBuffer.getChannelData(0);
            const pcm = new Int16Array(input.length);
            let sum = 0;
            const g = muted ? 0 : gainVal;
            for (let i = 0; i < input.length; i++) {
              const s = Math.max(-1, Math.min(1, input[i] * g));
              sum += s * s;
              pcm[i] = s < 0 ? s * 32768 : s * 32767;
            }
            const rms = Math.sqrt(sum / input.length);
            ringEl.style.transform = 'scale(' + (1 + Math.min(0.4, rms * 2.5)).toFixed(3) + ')';
            ws.send(pcm.buffer);
          };
          src.connect(proc);
          proc.connect(ctx.destination);
        };

        ws.onclose = () => { cleanup(); statusEl.textContent = 'Đã ngắt kết nối — bấm nút Micro để nối lại'; };
        ws.onerror = () => { statusEl.textContent = 'Lỗi kết nối WebSocket tới PC'; cleanup(); };
      } catch (e) {
        statusEl.textContent = 'Lỗi Micro: ' + (e && e.message ? e.message : e);
        cleanup();
      }
    }

    function cleanup() {
      live = false; muted = false;
      if (proc) { proc.disconnect(); proc = null; }
      if (ctx) { ctx.close().catch(() => {}); ctx = null; }
      if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }
      if (ws) { ws.close(); ws = null; }
      micBtn.classList.remove('live', 'muted');
      micLabel.textContent = 'BẤM ĐỂ HÁT';
      ringEl.style.transform = 'scale(1)';
      muteBtn.disabled = true; stopBtn.disabled = true;
    }

    function toggleMute() {
      muted = !muted;
      micBtn.classList.toggle('muted', muted);
      micLabel.textContent = muted ? 'ĐANG TẮT TIẾNG' : 'ĐANG HÁT LIVE';
      muteBtn.textContent = muted ? 'Mở tiếng lại' : 'Tắt tiếng';
    }

    micBtn.addEventListener('click', () => { if (!live) start(); else toggleMute(); });
    muteBtn.addEventListener('click', toggleMute);
    stopBtn.addEventListener('click', cleanup);
  </script>
</body>
</html>`;
}

export function phoneMicPlugin(): Plugin {
  return {
    name: 'mrt-phone-wireless-mic',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!handleHttpRequest(req, res)) next();
      });

      // Attach WebSocket PCM upgrade handler to Vite's HTTP server (:5173/ws-mic)
      server.httpServer?.on('upgrade', (req, socket, head) => {
        handleWsUpgrade(req, socket, head);
      });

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
                if (handleHttpRequest(req, res)) return;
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
            httpsServer.on('upgrade', (req, socket, head) => {
              handleWsUpgrade(req, socket, head);
            });
            httpsServer.on('error', () => {});
            httpsServer.listen(PHONE_MIC_HTTPS_PORT, '0.0.0.0', () => {
              console.log(
                `  ➜  Phone Wireless Mic (HTTPS + WSS PCM): https://${lanIp}:${PHONE_MIC_HTTPS_PORT}/phone-mic`
              );
            });
          });
      }
    },
  };
}
