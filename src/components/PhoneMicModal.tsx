import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Mic,
  MicOff,
  Monitor,
  QrCode,
  Radio,
  RefreshCw,
  Smartphone,
  Usb,
  Wifi,
  X,
} from 'lucide-react';
import QRCode from 'qrcode';
import { audioEngine } from '../audio/WebAudioEngine';
import { getNativeRuntimeInfo, isNativeTauriApp } from '../utils/nativeBridge';
import {
  isAndroidNativeMicAvailable,
  startAndroidNativeMic,
} from '../utils/androidMicBridge';

interface PhoneMicModalProps {
  open: boolean;
  onConnectionChange: (connected: boolean) => void;
  onClose: () => void;
}

function makeRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 4; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

function isLikelyAndroid(): boolean {
  return typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent);
}

const LAST_PC_IP_KEY = 'mrt_last_pc_ip_v1';
const LAST_PC_PORT_KEY = 'mrt_last_pc_port_v1';

export const PhoneMicModal: React.FC<PhoneMicModalProps> = ({
  open,
  onConnectionChange,
  onClose,
}) => {
  const [roleTab, setRoleTab] = useState<'receiver' | 'sender'>(() =>
    isLikelyAndroid() ? 'sender' : 'receiver'
  );

  // ==================== PC RECEIVER STATE (WebSocket PCM) ====================
  const [roomCode, setRoomCode] = useState<string>(() => makeRoomCode());
  const [pcLanIp, setPcLanIp] = useState<string>('');
  const [pcPort, setPcPort] = useState<number>(5173);
  const [phoneUrl, setPhoneUrl] = useState<string>('');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [recvStatus, setRecvStatus] = useState<'idle' | 'waiting' | 'connected'>('idle');
  const [copied, setCopied] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const pcWsRef = useRef<WebSocket | null>(null);

  // ==================== ANDROID SENDER STATE (WebSocket PCM) ====================
  const [targetIp, setTargetIp] = useState<string>(
    () => localStorage.getItem(LAST_PC_IP_KEY) || '192.168.1.178'
  );
  const [targetPort, setTargetPort] = useState<string>(
    () => localStorage.getItem(LAST_PC_PORT_KEY) || '5175'
  );
  const [targetRoom, setTargetRoom] = useState<string>('MRT1');
  const [senderStatus, setSenderStatus] = useState<'idle' | 'connecting' | 'connected'>('idle');
  const [senderMuted, setSenderMuted] = useState(false);
  const [senderGain, setSenderGain] = useState(1.3);
  const [senderLevel, setSenderLevel] = useState(0);
  const [pingResult, setPingResult] = useState<string | null>(null);

  const senderWsRef = useRef<WebSocket | null>(null);
  const senderStreamRef = useRef<MediaStream | null>(null);
  const senderCtxRef = useRef<AudioContext | null>(null);
  const senderProcRef = useRef<ScriptProcessorNode | null>(null);
  const senderNativeMicStopRef = useRef<(() => void) | null>(null);
  const senderGainValRef = useRef<number>(1.3);
  const senderMutedRef = useRef<boolean>(false);

  // ==================== PC RECEIVER LOGIC (Direct PCM over WebSocket) ====================
  const stopReceiver = (keepIdle = false) => {
    if (pcWsRef.current) {
      pcWsRef.current.close();
      pcWsRef.current = null;
    }
    audioEngine.stopRemotePcmMic();
    onConnectionChange(false);
    if (keepIdle) setRecvStatus('idle');
  };

  const startRoomListener = async (code: string) => {
    setErrMsg(null);
    stopReceiver(false);
    setRecvStatus('waiting');

    try {
      let wsUrl = '';
      let displayIp = '127.0.0.1';
      let sigPort = 5173;
      let qrTargetUrl = '';

      if (isNativeTauriApp()) {
        const runtime = await getNativeRuntimeInfo();
        displayIp = runtime?.lanIp || '192.168.1.178';
        sigPort = runtime?.signalingPort || 5175;
        wsUrl = `ws://127.0.0.1:${sigPort}/ws-mic?room=${encodeURIComponent(code)}&role=pc`;
        qrTargetUrl = `http://${displayIp}:${sigPort}`;
      } else {
        const infoResp = await fetch('/api/phone-mic/info');
        const info = (await infoResp.json()) as {
          lanIp: string;
          httpsPort: number;
          baseUrl: string;
        };
        displayIp = info.lanIp;
        sigPort = Number(window.location.port) || 5173;
        const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        wsUrl = `${proto}//${window.location.host}/ws-mic?room=${encodeURIComponent(code)}&role=pc`;
        qrTargetUrl = `${info.baseUrl}?room=${encodeURIComponent(code)}`;
      }

      setPcLanIp(displayIp);
      setPcPort(sigPort);
      setPhoneUrl(qrTargetUrl);

      const qr = await QRCode.toDataURL(qrTargetUrl, {
        width: 200,
        margin: 2,
        color: { dark: '#09090b', light: '#ffffff' },
      });
      setQrDataUrl(qr);

      const ws = new WebSocket(wsUrl);
      ws.binaryType = 'arraybuffer';
      pcWsRef.current = ws;

      ws.onmessage = async (ev) => {
        if (ev.data instanceof ArrayBuffer) {
          audioEngine.pushRemotePcmChunk(new Int16Array(ev.data));
          return;
        }
        try {
          const msg = JSON.parse(String(ev.data)) as { type?: string };
          if (msg.type === 'phone-connected') {
            await audioEngine.startRemotePcmMic();
            setRecvStatus('connected');
            onConnectionChange(true);
          } else if (msg.type === 'phone-disconnected') {
            audioEngine.stopRemotePcmMic();
            setRecvStatus('waiting');
            onConnectionChange(false);
          }
        } catch {
          // ignore non-json
        }
      };

      ws.onerror = () => {
        setErrMsg(`Không mở được kênh nhận WebSocket cục bộ (cổng ${sigPort}).`);
      };
    } catch (err: unknown) {
      setErrMsg(err instanceof Error ? err.message : 'Không thể khởi tạo kênh nhận Micro ĐT.');
      setRecvStatus('idle');
    }
  };

  // ==================== ANDROID SENDER LOGIC (Direct PCM over WebSocket) ====================
  const stopSender = () => {
    if (senderNativeMicStopRef.current) {
      senderNativeMicStopRef.current();
      senderNativeMicStopRef.current = null;
    }
    if (senderProcRef.current) {
      senderProcRef.current.disconnect();
      senderProcRef.current = null;
    }
    if (senderCtxRef.current) {
      void senderCtxRef.current.close().catch(() => {});
      senderCtxRef.current = null;
    }
    if (senderStreamRef.current) {
      senderStreamRef.current.getTracks().forEach((t) => t.stop());
      senderStreamRef.current = null;
    }
    if (senderWsRef.current) {
      senderWsRef.current.close();
      senderWsRef.current = null;
    }
    setSenderStatus('idle');
    setSenderMuted(false);
    senderMutedRef.current = false;
    setSenderLevel(0);
    onConnectionChange(false);
  };

  const handleTestPcConnection = async () => {
    setPingResult(null);
    setErrMsg(null);
    const cleanIp = targetIp.trim();
    const cleanPort = targetPort.trim() || '5175';
    const t0 = performance.now();
    try {
      const resp = await fetch(`http://${cleanIp}:${cleanPort}/api/phone-mic/ping`, {
        signal: AbortSignal.timeout(3500),
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const ms = Math.max(1, Math.round(performance.now() - t0));
      setPingResult(`✓ Kết nối PC tốt (${ms} ms) — sẵn sàng bấm Phát Mic!`);
    } catch {
      setPingResult(
        `✗ Không kết nối được ${cleanIp}:${cleanPort}. Kiểm tra cùng Wi-Fi, đúng cổng (5175 cho .exe / 5173 cho Web) hoặc tắt chặn cổng ${cleanPort} trong Windows Firewall.`
      );
    }
  };

  const startAndroidMicSender = async () => {
    setErrMsg(null);
    setPingResult(null);
    stopSender();

    const cleanIp = targetIp.trim();
    const cleanPort = targetPort.trim() || '5175';
    const cleanRoom = targetRoom.trim().toUpperCase() || 'MRT1';
    if (!cleanIp) {
      setErrMsg('Hãy nhập IP máy tính PC (hoặc bấm nút Cáp USB).');
      return;
    }

    localStorage.setItem(LAST_PC_IP_KEY, cleanIp);
    localStorage.setItem(LAST_PC_PORT_KEY, cleanPort);

    try {
      setSenderStatus('connecting');
      const useNativeAndroidMic = isAndroidNativeMicAvailable();
      let browserStream: MediaStream | null = null;

      if (!useNativeAndroidMic) {
        browserStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
          },
        });
        senderStreamRef.current = browserStream;
      }

      const wsUrl = `ws://${cleanIp}:${cleanPort}/ws-mic?room=${encodeURIComponent(cleanRoom)}&role=phone`;
      const ws = new WebSocket(wsUrl);
      ws.binaryType = 'arraybuffer';
      senderWsRef.current = ws;

      ws.onopen = () => {
        if (useNativeAndroidMic) {
          try {
            const handle = startAndroidNativeMic(
              (rawPcm) => {
                if (!senderWsRef.current || senderWsRef.current.readyState !== WebSocket.OPEN) return;
                const g = senderMutedRef.current ? 0 : senderGainValRef.current;
                const out = new Int16Array(rawPcm.length);
                let sum = 0;
                for (let i = 0; i < rawPcm.length; i++) {
                  const norm = Math.max(-1, Math.min(1, (rawPcm[i] / 32768) * g));
                  sum += norm * norm;
                  out[i] = norm < 0 ? norm * 32768 : norm * 32767;
                }
                setSenderLevel(Math.min(1, Math.sqrt(sum / rawPcm.length) * 3.0));
                senderWsRef.current.send(out.buffer);
              },
              (state, msg) => {
                if ((state === 'permission' || state === 'error') && msg) {
                  setErrMsg(msg);
                  stopSender();
                }
              }
            );
            senderNativeMicStopRef.current = handle.stop;
            setSenderStatus('connected');
            onConnectionChange(true);
          } catch (nativeErr: unknown) {
            setErrMsg(
              nativeErr instanceof Error
                ? nativeErr.message
                : 'Không thể mở Micro native Android.'
            );
            stopSender();
          }
          return;
        }

        if (!browserStream) return;
        setSenderStatus('connected');
        onConnectionChange(true);

        const ctx = new AudioContext({ sampleRate: 48000, latencyHint: 'interactive' });
        senderCtxRef.current = ctx;
        const src = ctx.createMediaStreamSource(browserStream);
        const proc = ctx.createScriptProcessor(512, 1, 1);
        senderProcRef.current = proc;

        proc.onaudioprocess = (ev) => {
          if (!senderWsRef.current || senderWsRef.current.readyState !== WebSocket.OPEN) return;
          const input = ev.inputBuffer.getChannelData(0);
          const pcm = new Int16Array(input.length);
          let sum = 0;
          const g = senderMutedRef.current ? 0 : senderGainValRef.current;
          for (let i = 0; i < input.length; i++) {
            const s = Math.max(-1, Math.min(1, input[i] * g));
            sum += s * s;
            pcm[i] = s < 0 ? s * 32768 : s * 32767;
          }
          setSenderLevel(Math.min(1, Math.sqrt(sum / input.length) * 3.0));
          senderWsRef.current.send(pcm.buffer);
        };

        src.connect(proc);
        proc.connect(ctx.destination);
      };

      ws.onerror = () => {
        setErrMsg(
          `Không kết nối được tới ws://${cleanIp}:${cleanPort}. Hãy bấm "Kiểm tra PC" để xem cổng có bị tường lửa chặn không.`
        );
        stopSender();
      };

      ws.onclose = () => {
        stopSender();
      };
    } catch (err: unknown) {
      setErrMsg(
        err instanceof Error
          ? `Lỗi mở Micro Android: ${err.message}`
          : 'Không thể mở Micro điện thoại. Hãy cấp quyền Micro cho ứng dụng.'
      );
      stopSender();
    }
  };

  useEffect(() => {
    if (open && roleTab === 'receiver' && recvStatus === 'idle') {
      void startRoomListener(roomCode);
    }
  }, [open, roleTab]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    return () => {
      stopReceiver(false);
      stopSender();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!open) return null;

  const handleNewRoom = () => {
    const next = makeRoomCode();
    setRoomCode(next);
    void startRoomListener(next);
  };

  const handleCopy = async () => {
    if (!phoneUrl) return;
    await navigator.clipboard.writeText(phoneUrl).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-md">
      <div className="relative max-h-[88dvh] w-full max-w-xl overflow-y-auto rounded-3xl border border-cyan-500/30 bg-zinc-900 p-5 shadow-2xl space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-cyan-500/20 text-cyan-400">
              <Smartphone className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-white">
                Micro Điện Thoại (PCM Siêu Ổn Định)
              </h2>
              <p className="text-[11px] text-zinc-400">
                Truyền âm thanh trực tiếp 1 cổng WebSocket • Hỗ trợ cả Wi-Fi & Cáp USB (&lt;10ms)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-zinc-800 p-2 text-zinc-400 hover:bg-zinc-700 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Dual Role Switcher */}
        <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-white/10 bg-zinc-950 p-1">
          <button
            type="button"
            onClick={() => setRoleTab('receiver')}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition cursor-pointer ${
              roleTab === 'receiver'
                ? 'bg-cyan-400 text-zinc-950'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Monitor className="h-3.5 w-3.5" />
            Nhận Mic (Trên PC)
          </button>
          <button
            type="button"
            onClick={() => setRoleTab('sender')}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition cursor-pointer ${
              roleTab === 'sender'
                ? 'bg-amber-400 text-zinc-950'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Radio className="h-3.5 w-3.5" />
            Làm Micro (Android)
          </button>
        </div>

        {errMsg && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
            {errMsg}
          </div>
        )}

        {/* ==================== TAB 1: PC RECEIVER ==================== */}
        {roleTab === 'receiver' ? (
          <div className="space-y-4">
            <div
              className={`flex items-center justify-between rounded-2xl border px-3.5 py-2.5 text-xs font-bold ${
                recvStatus === 'connected'
                  ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                  : 'border-white/10 bg-zinc-950/80 text-zinc-300'
              }`}
            >
              <span className="flex items-center gap-2">
                {recvStatus === 'connected' ? (
                  <>
                    <Mic className="h-4 w-4 animate-pulse" />
                    ĐÃ KẾT NỐI PCM! Giọng từ ĐT đang vào Vang & Auto-Tune
                  </>
                ) : (
                  <>
                    <QrCode className="h-4 w-4 text-cyan-400" />
                    Đang mở kênh nhận PCM (Phòng {roomCode})...
                  </>
                )}
              </span>

              {recvStatus === 'connected' ? (
                <button
                  type="button"
                  onClick={() => stopReceiver(true)}
                  className="rounded-xl bg-rose-500/20 border border-rose-500/40 px-2.5 py-1 text-[11px] text-rose-300 cursor-pointer"
                >
                  Ngắt Mic
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleNewRoom}
                  className="flex items-center gap-1 rounded-xl bg-zinc-800 px-2.5 py-1 text-[11px] text-zinc-300 hover:bg-zinc-700 cursor-pointer"
                >
                  <RefreshCw className="h-3 w-3" /> Đổi mã
                </button>
              )}
            </div>

            <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs space-y-2">
              <div className="font-bold text-amber-300">
                Thông số nhập vào App Android MRT LIVES STUDIO (Tab "Làm Micro"):
              </div>
              <div className="grid grid-cols-3 gap-2 font-mono text-center">
                <div className="rounded-xl bg-zinc-950/90 p-2">
                  <div className="text-[10px] text-zinc-400">IP Máy Tính</div>
                  <div className="font-extrabold text-white">{pcLanIp || '...'}</div>
                </div>
                <div className="rounded-xl bg-zinc-950/90 p-2">
                  <div className="text-[10px] text-zinc-400">Cổng (Port)</div>
                  <div className="font-extrabold text-cyan-300">{pcPort}</div>
                </div>
                <div className="rounded-xl bg-zinc-950/90 p-2">
                  <div className="text-[10px] text-zinc-400">Mã Phòng</div>
                  <div className="font-extrabold text-amber-300">{roomCode}</div>
                </div>
              </div>
              <p className="text-[10px] text-zinc-400">
                Mẹo Cáp USB (trễ &lt;10ms, không bị tường lửa): Cắm cáp USB điện thoại → chạy{' '}
                <code className="text-cyan-300">adb reverse tcp:{pcPort} tcp:{pcPort}</code> rồi chọn chế độ <strong>Cáp USB</strong> trên điện thoại.
              </p>
            </div>

            {!isNativeTauriApp() && (
              <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-12">
                <div className="sm:col-span-5 flex flex-col items-center justify-center rounded-2xl bg-white p-2.5">
                  {qrDataUrl && <img src={qrDataUrl} alt="QR Micro ĐT" className="h-36 w-36" />}
                  <span className="mt-1 font-mono text-[10px] font-bold text-zinc-900">
                    Quét QR nếu dùng trình duyệt
                  </span>
                </div>
                <div className="sm:col-span-7 space-y-2 text-xs text-zinc-300">
                  <p>Hoặc mở link này trên điện thoại chung Wi-Fi:</p>
                  {phoneUrl && (
                    <div className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-zinc-950 p-2">
                      <input
                        type="text"
                        readOnly
                        value={phoneUrl}
                        className="w-full bg-transparent font-mono text-[11px] text-cyan-300 outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => void handleCopy()}
                        className="shrink-0 rounded-lg bg-zinc-800 p-1.5 text-zinc-200 cursor-pointer"
                      >
                        {copied ? (
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        ) : (
          /* ==================== TAB 2: ANDROID WIRELESS/USB MIC SENDER ==================== */
          <div className="space-y-3.5">
            {/* Quick Wi-Fi vs USB Mode Presets */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={senderStatus !== 'idle'}
                onClick={() => {
                  setTargetIp(localStorage.getItem(LAST_PC_IP_KEY) || '192.168.1.178');
                  setTargetPort('5175');
                }}
                className="flex items-center gap-1 rounded-full border border-white/10 bg-zinc-950 px-3 py-1 text-[11px] font-bold text-zinc-200 cursor-pointer"
              >
                <Wifi className="h-3 w-3 text-cyan-400" /> Wi-Fi (.exe :5175)
              </button>
              <button
                type="button"
                disabled={senderStatus !== 'idle'}
                onClick={() => {
                  setTargetIp('127.0.0.1');
                  setTargetPort('5175');
                }}
                className="flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-bold text-emerald-300 cursor-pointer"
              >
                <Usb className="h-3 w-3" /> Cáp USB (127.0.0.1)
              </button>
              <button
                type="button"
                onClick={() => void handleTestPcConnection()}
                className="ml-auto rounded-full bg-zinc-800 px-3 py-1 text-[11px] font-bold text-amber-300 hover:bg-zinc-700 cursor-pointer"
              >
                Kiểm tra PC
              </button>
            </div>

            {pingResult && (
              <div
                className={`rounded-xl border px-3 py-2 text-[11px] font-medium ${
                  pingResult.startsWith('✓')
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                    : 'border-amber-500/40 bg-amber-500/10 text-amber-200'
                }`}
              >
                {pingResult}
              </div>
            )}

            <div className="grid grid-cols-12 gap-2">
              <div className="col-span-6 space-y-1">
                <label className="text-[11px] text-zinc-400">IP Máy Tính PC</label>
                <input
                  type="text"
                  value={targetIp}
                  disabled={senderStatus !== 'idle'}
                  onChange={(e) => setTargetIp(e.target.value)}
                  placeholder="192.168.1.178"
                  className="w-full rounded-xl border border-white/10 bg-zinc-950 px-3 py-2 font-mono text-xs text-white outline-none focus:border-amber-400"
                />
              </div>
              <div className="col-span-3 space-y-1">
                <label className="text-[11px] text-zinc-400">Cổng</label>
                <input
                  type="text"
                  value={targetPort}
                  disabled={senderStatus !== 'idle'}
                  onChange={(e) => setTargetPort(e.target.value)}
                  placeholder="5175"
                  className="w-full rounded-xl border border-white/10 bg-zinc-950 px-2.5 py-2 font-mono text-xs text-cyan-300 outline-none focus:border-amber-400"
                />
              </div>
              <div className="col-span-3 space-y-1">
                <label className="text-[11px] text-zinc-400">Mã Phòng</label>
                <input
                  type="text"
                  value={targetRoom}
                  disabled={senderStatus !== 'idle'}
                  onChange={(e) => setTargetRoom(e.target.value.toUpperCase())}
                  placeholder="MRT1"
                  className="w-full rounded-xl border border-white/10 bg-zinc-950 px-2.5 py-2 font-mono text-xs font-bold text-amber-300 uppercase outline-none focus:border-amber-400"
                />
              </div>
            </div>

            {/* Big Glowing Wireless Karaoke Mic Button */}
            <div className="flex flex-col items-center justify-center py-3">
              <div className="relative flex items-center justify-center">
                <div
                  className="absolute h-40 w-40 rounded-full border-2 border-amber-400/40 transition-transform duration-75"
                  style={{ transform: `scale(${1 + senderLevel * 0.45})` }}
                />
                <button
                  type="button"
                  onClick={() => {
                    if (senderStatus === 'idle') {
                      void startAndroidMicSender();
                    } else {
                      const nextMute = !senderMuted;
                      setSenderMuted(nextMute);
                      senderMutedRef.current = nextMute;
                    }
                  }}
                  className={`relative z-10 flex h-36 w-36 flex-col items-center justify-center gap-2 rounded-full border-4 font-extrabold text-xs transition cursor-pointer shadow-2xl ${
                    senderStatus === 'connected'
                      ? senderMuted
                        ? 'border-rose-400 bg-rose-600 text-white'
                        : 'border-emerald-300 bg-gradient-to-br from-emerald-500 to-cyan-600 text-zinc-950 shadow-emerald-500/40'
                      : senderStatus === 'connecting'
                        ? 'border-amber-400 bg-amber-500/20 text-amber-300 animate-pulse'
                        : 'border-zinc-700 bg-zinc-950 text-white hover:border-amber-400'
                  }`}
                >
                  {senderMuted ? <MicOff className="h-10 w-10" /> : <Mic className="h-10 w-10" />}
                  <span>
                    {senderStatus === 'idle'
                      ? 'BẤM PHÁT MIC'
                      : senderStatus === 'connecting'
                        ? 'ĐANG NỐI PC...'
                        : senderMuted
                          ? 'ĐANG TẮT TIẾNG'
                          : 'ĐANG HÁT LIVE'}
                  </span>
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-zinc-950/80 p-3.5 space-y-3">
              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-zinc-300">Độ nhạy Micro điện thoại</span>
                  <span className="font-mono font-bold text-amber-400">
                    {Math.round(senderGain * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.4}
                  max={2.5}
                  step={0.05}
                  value={senderGain}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setSenderGain(v);
                    senderGainValRef.current = v;
                  }}
                  className="studio-slider w-full"
                />
              </div>

              {senderStatus !== 'idle' && (
                <button
                  type="button"
                  onClick={stopSender}
                  className="w-full rounded-xl border border-rose-500/40 bg-rose-500/20 py-2 text-xs font-bold text-rose-300 hover:bg-rose-500/30 cursor-pointer"
                >
                  Ngắt Kết Nối Micro Khỏi PC
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
