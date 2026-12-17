import type { AudioDeviceItem } from '../types/audio';

const BLUETOOTH_KEYWORDS = [
  'bluetooth',
  'hands-free',
  'hfp',
  'airpods',
  'jbl',
  'marshall',
  'harman',
  'bose',
  'sony wh',
  'sony wf',
  'anker',
  'soundcore',
  'loa keo',
  'acnos',
  'kcbox',
  'paramax',
];

function normalizeLabel(label: string): string {
  return label
    .toLowerCase()
    .replace(/\(.*?\)/g, ' ')
    .replace(/hands-free|ag audio|stereo|headset|headphones|microphone|speakers|default|communications/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function looksLikeBluetooth(label: string): boolean {
  const lower = label.toLowerCase();
  return BLUETOOTH_KEYWORDS.some((kw) => lower.includes(kw));
}

export function detectBluetoothHfpConflict(
  input: AudioDeviceItem | undefined,
  output: AudioDeviceItem | undefined
): { hasConflict: boolean; message: string | null } {
  if (!input || !output) {
    return { hasConflict: false, message: null };
  }

  const inputBt = looksLikeBluetooth(input.label);
  const outputBt = looksLikeBluetooth(output.label);
  if (!inputBt && !outputBt) {
    return { hasConflict: false, message: null };
  }

  const sameGroup = Boolean(input.groupId && output.groupId && input.groupId === output.groupId);
  const normIn = normalizeLabel(input.label);
  const normOut = normalizeLabel(output.label);
  const sameName = Boolean(normIn.length >= 3 && normOut.length >= 3 && (normIn.includes(normOut) || normOut.includes(normIn)));

  if (sameGroup || sameName) {
    return {
      hasConflict: true,
      message:
        'Cảnh báo HFP Bluetooth: Bạn đang chọn cùng 1 thiết bị Bluetooth cho cả Micro và Loa. Hệ điều hành sẽ ép âm thanh xuống mono 8kHz rất kém. Hãy chọn Micro USB / Mic máy tính làm đầu vào và giữ Loa Bluetooth làm đầu ra!',
    };
  }

  return { hasConflict: false, message: null };
}

export function extractYouTubeVideoId(urlOrId: string): string | null {
  const trimmed = urlOrId.trim();
  if (!trimmed) return null;

  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    return trimmed;
  }

  try {
    const url = new URL(trimmed);
    const host = url.hostname.replace(/^www\./, '');
    if (host === 'youtu.be') {
      const id = url.pathname.replace('/', '').slice(0, 11);
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
      const v = url.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
      const parts = url.pathname.split('/').filter(Boolean);
      const embedIdx = parts.findIndex((p) => p === 'embed' || p === 'shorts' || p === 'live');
      if (embedIdx >= 0 && parts[embedIdx + 1] && /^[a-zA-Z0-9_-]{11}$/.test(parts[embedIdx + 1])) {
        return parts[embedIdx + 1];
      }
    }
  } catch {
    return null;
  }

  return null;
}
