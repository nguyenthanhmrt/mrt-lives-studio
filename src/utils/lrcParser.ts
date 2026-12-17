import type { LrcLine } from '../types/audio';

const TIME_TAG_REGEX = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g;

export function parseLrc(content: string): LrcLine[] {
  const lines: LrcLine[] = [];
  const rawLines = content.split(/\r?\n/);

  for (const rawLine of rawLines) {
    const matches = [...rawLine.matchAll(TIME_TAG_REGEX)];
    if (matches.length === 0) continue;

    const text = rawLine.replace(TIME_TAG_REGEX, '').trim();
    if (!text) continue;

    for (const match of matches) {
      const minutes = Number(match[1]);
      const seconds = Number(match[2]);
      const fracStr = match[3] ?? '0';
      const frac =
        fracStr.length === 3
          ? Number(fracStr) / 1000
          : fracStr.length === 2
            ? Number(fracStr) / 100
            : Number(fracStr) / 10;

      const timeSec = Math.max(0, minutes * 60 + seconds + frac);
      lines.push({ timeSec, text });
    }
  }

  lines.sort((a, b) => a.timeSec - b.timeSec);
  return lines;
}

/**
 * Returns the active LRC line index compensated for Bluetooth speaker delay.
 * Because Bluetooth audio reaches the user's ears `syncOffsetMs` later than the
 * audio clock, we subtract `syncOffsetMs / 1000` so lyrics light up right as
 * the beat hits the Bluetooth speaker.
 */
export function getActiveLrcIndex(
  lines: LrcLine[],
  currentTimeSec: number,
  syncOffsetMs = 0
): number {
  if (lines.length === 0) return -1;
  const effectiveTime = Math.max(0, currentTimeSec - Math.max(0, syncOffsetMs) / 1000);

  let activeIndex = -1;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].timeSec <= effectiveTime) {
      activeIndex = i;
    } else {
      break;
    }
  }
  return activeIndex;
}
