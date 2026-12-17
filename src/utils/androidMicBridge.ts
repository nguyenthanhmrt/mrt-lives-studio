export interface MrtAndroidMicInterface {
  isAvailable: () => boolean;
  hasPermission: () => boolean;
  requestPermission: () => void;
  startCapture: () => string;
  stopCapture: () => void;
}

type PcmListener = (pcm: Int16Array, sampleRate: number) => void;
type StatusListener = (state: string, message: string) => void;

const pcmListeners = new Set<PcmListener>();
const statusListeners = new Set<StatusListener>();
let installedGlobalHooks = false;

function getNativeBridge(): MrtAndroidMicInterface | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as unknown as { MrtAndroidMic?: MrtAndroidMicInterface }).MrtAndroidMic;
}

export function isAndroidNativeMicAvailable(): boolean {
  try {
    return Boolean(getNativeBridge()?.isAvailable?.());
  } catch {
    return false;
  }
}

export function decodeBase64Int16Pcm(b64: string): Int16Array {
  const binary = atob(b64);
  const byteLen = binary.length;
  const bytes = new Uint8Array(byteLen);
  for (let i = 0; i < byteLen; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 2));
}

function ensureGlobalHooks(): void {
  if (installedGlobalHooks || typeof window === 'undefined') return;
  installedGlobalHooks = true;

  const w = window as unknown as {
    __onAndroidMicPcm?: (b64: string, sampleRate: number) => void;
    __onAndroidMicStatus?: (state: string, message: string) => void;
  };

  w.__onAndroidMicPcm = (b64: string, sampleRate: number) => {
    if (pcmListeners.size === 0 || !b64) return;
    try {
      const pcm = decodeBase64Int16Pcm(b64);
      for (const cb of pcmListeners) {
        cb(pcm, sampleRate);
      }
    } catch {
      // ignore malformed chunk
    }
  };

  w.__onAndroidMicStatus = (state: string, message: string) => {
    for (const cb of statusListeners) {
      cb(state, message);
    }
  };
}

export function startAndroidNativeMic(
  onPcm: PcmListener,
  onStatus?: StatusListener
): { stop: () => void; sampleRate: number } {
  const bridge = getNativeBridge();
  if (!bridge?.isAvailable?.()) {
    throw new Error('Không tìm thấy cầu nối Micro native Android.');
  }

  ensureGlobalHooks();
  pcmListeners.add(onPcm);
  if (onStatus) statusListeners.add(onStatus);

  const res = bridge.startCapture();
  if (res === 'PERMISSION_REQUIRED') {
    pcmListeners.delete(onPcm);
    if (onStatus) statusListeners.delete(onStatus);
    throw new Error(
      'Chưa cấp quyền Micro trên Android. Hãy bấm "Cho phép" (Allow) trên hộp thoại Android rồi bấm bật lại.'
    );
  }
  if (!res.startsWith('OK')) {
    pcmListeners.delete(onPcm);
    if (onStatus) statusListeners.delete(onStatus);
    throw new Error(
      'Không khởi tạo được Micro phần cứng Android. Kiểm tra xem có ứng dụng khác đang dùng Micro không.'
    );
  }

  const parsedRate = Number(res.split(':')[1]) || 48000;

  return {
    sampleRate: parsedRate,
    stop: () => {
      pcmListeners.delete(onPcm);
      if (onStatus) statusListeners.delete(onStatus);
      if (pcmListeners.size === 0) {
        try {
          bridge.stopCapture();
        } catch {
          // ignore
        }
      }
    },
  };
}
