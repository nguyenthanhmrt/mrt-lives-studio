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
  Wifi,
  X,
} from 'lucide-react';
import QRCode from 'qrcode';
import { audioEngine } from '../audio/WebAudioEngine';
import { getNativeRuntimeInfo, isNativeTauriApp } from '../utils/nativeBridge';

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

  // ==================== PC RECEIVER STATE ====================
  const [roomCode, setRoomCode] = useState<string>(() => makeRoomCode());
  const [pcLanIp, setPcLanIp] = useState<string>('');
  const [pcSignalingPort, setPcSignalingPort] = useState<number>(5173);
  const [phoneUrl, setPhoneUrl] = useState<string>('');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [recvStatus, setRecvStatus] = useState<'idle' | 'waiting' | 'connecting' | 'connected'>(
    'idle'
  );
  const [copied, setCopied] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const pcRecvRef = useRef<RTCPeerConnection | null>(null);
  const recvPollRef = useRef<number | null>(null);
  const handledOfferSdpRef = useRef<string | null>(null);

  // ==================== ANDROID SENDER STATE ====================
  const [targetIp, setTargetIp] = useState<string>(
    () => localStorage.getItem(LAST_PC_IP_KEY) || '192.168.1.178'
  );
  const [targetPort, setTargetPort] = useState<string>(
    () => localStorage.getItem(LAST_PC_PORT_KEY) || '5175'
  );
  const [targetRoom, setTargetRoom] = useState<string>('MRT1');
  const [senderStatus, setSenderStatus] = useState<'idle' | 'connecting' | 'connected'>('idle');
  const [senderMuted, setSenderMuted] = useState(false);
  const [senderGain, setSenderGain] = useState(1.25);
  const [senderLevel, setSenderLevel] = useState(0);

  const senderPcRef = useRef<RTCPeerConnection | null>(null);
  const senderStreamRef = useRef<MediaStream | null>(null);
  const senderCtxRef = useRef<AudioContext | null>(null);
  const senderGainNodeRef = useRef<GainNode | null>(null);
  const senderPollRef = useRef<number | null>(null);
  const senderRafRef = useRef<number>(0);

  // ==================== PC RECEIVER LOGIC ====================
  const stopReceiver = (keepIdle = false) => {
    if (recvPollRef.current) {
      window.clearInterval(recvPollRef.current);
      recvPollRef.current = null;
    }
    if (pcRecvRef.current) {
      pcRecvRef.current.close();
      pcRecvRef.current = null;
    }
    handledOfferSdpRef.current = null;
    audioEngine.disconnectRemoteMicStream();
    onConnectionChange(false);
    if (keepIdle) setRecvStatus('idle');
  };

  const startRoomListener = async (code: string) => {
    setErrMsg(null);
    stopReceiver(false);
    setRecvStatus('waiting');

    try {
      let apiBase = '';
      let displayIp = '127.0.0.1';
      let sigPort = 5173;
      let qrTargetUrl = '';

      if (isNativeTauriApp()) {
        const runtime = await getNativeRuntimeInfo();
        displayIp = runtime?.lanIp || '192.168.1.178';
        sigPort = runtime?.signalingPort || 5175;
        apiBase = `http://127.0.0.1:${sigPort}`;
        qrTargetUrl = `http://${displayIp}:${sigPort}/?room=${encodeURIComponent(code)}`;
      } else {
        const infoResp = await fetch('/api/phone-mic/info');
        const info = (await infoResp.json()) as {
          lanIp: string;
          httpsPort: number;
          baseUrl: string;
        };
        displayIp = info.lanIp;
        sigPort = Number(window.location.port) || 5173;
        apiBase = '';
        qrTargetUrl = `${info.baseUrl}?room=${encodeURIComponent(code)}`;
      }

      setPcLanIp(displayIp);
      setPcSignalingPort(sigPort);
      setPhoneUrl(qrTargetUrl);

      const qr = await QRCode.toDataURL(qrTargetUrl, {
        width: 220,
        margin: 2,
        color: { dark: '#09090b', light: '#ffffff' },
      });
      setQrDataUrl(qr);

      await fetch(`${apiBase}/api/phone-mic/reset?room=${encodeURIComponent(code)}`, {
        method: 'POST',
      });

      recvPollRef.current = window.setInterval(async () => {
        try {
          const resp = await fetch(
            `${apiBase}/api/phone-mic/pc-poll?room=${encodeURIComponent(code)}`
          );
          const msg = (await resp.json()) as {
            offer?: RTCSessionDescriptionInit | null;
            candidates?: RTCIceCandidateInit[];
          };

          if (msg.offer && msg.offer.sdp && msg.offer.sdp !== handledOfferSdpRef.current) {
            handledOfferSdpRef.current = msg.offer.sdp;
            setRecvStatus('connecting');

            if (pcRecvRef.current) pcRecvRef.current.close();
            const pc = new RTCPeerConnection({ iceServers: [] });
            pcRecvRef.current = pc;

            pc.ontrack = (ev) => {
              const remoteStream = ev.streams[0] ?? new MediaStream([ev.track]);
              void audioEngine.connectRemoteMicStream(remoteStream);
            };

            pc.onicecandidate = (ev) => {
              if (ev.candidate) {
                void fetch(`${apiBase}/api/phone-mic/ice?room=${encodeURIComponent(code)}`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ role: 'pc', candidate: ev.candidate }),
                });
              }
            };

            pc.onconnectionstatechange = () => {
              if (pc.connectionState === 'connected') {
                setRecvStatus('connected');
                onConnectionChange(true);
              } else if (
                pc.connectionState === 'disconnected' ||
                pc.connectionState === 'failed'
              ) {
                setRecvStatus('waiting');
                audioEngine.disconnectRemoteMicStream();
                onConnectionChange(false);
              }
            };

            await pc.setRemoteDescription(new RTCSessionDescription(msg.offer));
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);

            await fetch(`${apiBase}/api/phone-mic/answer?room=${encodeURIComponent(code)}`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ answer }),
            });
          }

          if (Array.isArray(msg.candidates) && pcRecvRef.current) {
            for (const cand of msg.candidates) {
              await pcRecvRef.current.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
            }
          }
        } catch {
          // ignore transient poll hiccups
        }
      }, 450);
    } catch (err: unknown) {
      setErrMsg(err instanceof Error ? err.message : 'Không thể khởi tạo phòng Micro Điện Thoại.');
      setRecvStatus('idle');
    }
  };

  // ==================== ANDROID WIRELESS MIC SENDER LOGIC ====================
  const stopSender = () => {
    if (senderPollRef.current) {
      window.clearInterval(senderPollRef.current);
      senderPollRef.current = null;
    }
    if (senderRafRef.current) {
      window.cancelAnimationFrame(senderRafRef.current);
      senderRafRef.current = 0;
    }
    if (senderPcRef.current) {
      senderPcRef.current.close();
      senderPcRef.current = null;
    }
    if (senderStreamRef.current) {
      senderStreamRef.current.getTracks().forEach((t) => t.stop());
      senderStreamRef.current = null;
    }
    if (senderCtxRef.current) {
      void senderCtxRef.current.close().catch(() => {});
      senderCtxRef.current = null;
    }
    senderGainNodeRef.current = null;
    setSenderStatus('idle');
    setSenderMuted(false);
    setSenderLevel(0);
    onConnectionChange(false);
  };

  const startAndroidMicSender = async () => {
    setErrMsg(null);
    stopSender();

    const cleanIp = targetIp.trim();
    const cleanPort = targetPort.trim() || '5175';
    const cleanRoom = targetRoom.trim().toUpperCase() || 'MRT1';
    if (!cleanIp) {
      setErrMsg('Hãy nhập địa chỉ IP của máy tính PC (hiển thị ở tab Nhận Mic trên PC).');
      return;
    }

    localStorage.setItem(LAST_PC_IP_KEY, cleanIp);
    localStorage.setItem(LAST_PC_PORT_KEY, cleanPort);
    const apiBase = `http://${cleanIp}:${cleanPort}`;

    try {
      setSenderStatus('connecting');
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });
      senderStreamRef.current = stream;

      const ctx = new AudioContext({ latencyHint: 'interactive' });
      senderCtxRef.current = ctx;
      const src = ctx.createMediaStreamSource(stream);
      const gain = ctx.createGain();
      gain.gain.value = senderGain;
      senderGainNodeRef.current = gain;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      const dest = ctx.createMediaStreamDestination();
      src.connect(gain);
      gain.connect(analyser);
      gain.connect(dest);

      const buf = new Float32Array(analyser.fftSize);
      const loop = () => {
        analyser.getFloatTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
        setSenderLevel(Math.min(1, Math.sqrt(sum / buf.length) * 3.2));
        senderRafRef.current = window.requestAnimationFrame(loop);
      };
      loop();

      const pc = new RTCPeerConnection({ iceServers: [] });
      senderPcRef.current = pc;
      dest.stream.getTracks().forEach((t) => pc.addTrack(t, dest.stream));

      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          void fetch(`${apiBase}/api/phone-mic/ice?room=${encodeURIComponent(cleanRoom)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ role: 'phone', candidate: ev.candidate }),
          });
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') {
          setSenderStatus('connected');
          onConnectionChange(true);
        } else if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed') {
          setErrMsg('Mất kết nối Wi-Fi tới PC — kiểm tra lại cùng mạng Wi-Fi rồi bấm kết nối lại.');
          stopSender();
        }
      };

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      const offerResp = await fetch(
        `${apiBase}/api/phone-mic/offer?room=${encodeURIComponent(cleanRoom)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ offer }),
        }
      );
      if (!offerResp.ok) {
        throw new Error(`PC không phản hồi (HTTP ${offerResp.status}). Kiểm tra IP & Cổng.`);
      }

      let answerSet = false;
      senderPollRef.current = window.setInterval(async () => {
        try {
          const res = await fetch(
            `${apiBase}/api/phone-mic/phone-poll?room=${encodeURIComponent(cleanRoom)}`
          );
          const msg = (await res.json()) as {
            answer?: RTCSessionDescriptionInit | null;
            candidates?: RTCIceCandidateInit[];
          };
          if (!answerSet && msg.answer && senderPcRef.current) {
            answerSet = true;
            await senderPcRef.current.setRemoteDescription(new RTCSessionDescription(msg.answer));
          }
          if (Array.isArray(msg.candidates) && senderPcRef.current) {
            for (const c of msg.candidates) {
              await senderPcRef.current.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
            }
          }
        } catch {
          // ignore transient poll hiccups
        }
      }, 450);
    } catch (err: unknown) {
      setErrMsg(
        err instanceof Error
          ? `Không thể kết nối Mic tới PC: ${err.message}`
          : 'Không thể mở Micro hoặc không tìm thấy PC trên cùng mạng Wi-Fi.'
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
      <div className="relative max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-cyan-500/30 bg-zinc-900 p-5 shadow-2xl space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-cyan-500/20 text-cyan-400">
              <Smartphone className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-white">
                Micro Điện Thoại Không Dây (Wi-Fi)
              </h2>
              <p className="text-[11px] text-zinc-400">
                App Android làm Micro thu âm • Truyền thẳng vào Vang Số & Auto-Tune trên PC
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

        {/* Dual Role Switcher: PC Receiver vs Android Mic Sender */}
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
            Nhận Mic (Dùng trên PC)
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
            Làm Micro (Dùng trên Android)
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
                  : recvStatus === 'connecting'
                    ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                    : 'border-white/10 bg-zinc-950/80 text-zinc-300'
              }`}
            >
              <span className="flex items-center gap-2">
                {recvStatus === 'connected' ? (
                  <>
                    <Mic className="h-4 w-4 animate-pulse" />
                    ĐÃ KẾT NỐI! Giọng từ Android đang vào Vang & Auto-Tune
                  </>
                ) : recvStatus === 'connecting' ? (
                  <>
                    <Wifi className="h-4 w-4 animate-pulse" />
                    Đang bắt tay kết nối âm thanh Wi-Fi...
                  </>
                ) : (
                  <>
                    <QrCode className="h-4 w-4 text-cyan-400" />
                    Đang chờ điện thoại kết nối (Phòng {roomCode})...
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

            {/* Direct Connection Card for MRT LIVES Android App */}
            <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs">
              <div className="font-bold text-amber-300 mb-1.5">
                Kết nối từ App Android MRT LIVES STUDIO (Nhanh nhất, không cần trình duyệt):
              </div>
              <div className="grid grid-cols-3 gap-2 font-mono text-center">
                <div className="rounded-xl bg-zinc-950/90 p-2">
                  <div className="text-[10px] text-zinc-400">IP Máy Tính</div>
                  <div className="font-extrabold text-white">{pcLanIp || '...'}</div>
                </div>
                <div className="rounded-xl bg-zinc-950/90 p-2">
                  <div className="text-[10px] text-zinc-400">Cổng (Port)</div>
                  <div className="font-extrabold text-cyan-300">{pcSignalingPort}</div>
                </div>
                <div className="rounded-xl bg-zinc-950/90 p-2">
                  <div className="text-[10px] text-zinc-400">Mã Phòng</div>
                  <div className="font-extrabold text-amber-300">{roomCode}</div>
                </div>
              </div>
            </div>

            {/* QR Fallback for Web Browser on Phone */}
            {!isNativeTauriApp() && (
              <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-12">
                <div className="sm:col-span-5 flex flex-col items-center justify-center rounded-2xl bg-white p-2.5">
                  {qrDataUrl && (
                    <img src={qrDataUrl} alt="QR Micro ĐT" className="h-36 w-36" />
                  )}
                  <span className="mt-1 font-mono text-[11px] font-bold text-zinc-900">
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
          /* ==================== TAB 2: ANDROID WIRELESS MIC SENDER ==================== */
          <div className="space-y-4">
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
            <div className="flex flex-col items-center justify-center py-4">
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
                      if (senderGainNodeRef.current) {
                        senderGainNodeRef.current.gain.value = nextMute ? 0 : senderGain;
                      }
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

              <p className="mt-4 text-center text-xs text-zinc-400">
                {senderStatus === 'connected'
                  ? '✓ Đã nối Wi-Fi tới PC! Giọng hát của bạn đang đi thẳng qua Vang & Auto-Tune trên PC.'
                  : 'Nhập IP, Cổng (5175 cho bản .exe Windows, 5173 cho Web) và Mã Phòng hiện trên PC rồi bấm nút tròn.'}
              </p>
            </div>

            {/* Gain + Disconnect Controls */}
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
                  max={2.2}
                  step={0.05}
                  value={senderGain}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setSenderGain(v);
                    if (senderGainNodeRef.current && !senderMuted) {
                      senderGainNodeRef.current.gain.value = v;
                    }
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
