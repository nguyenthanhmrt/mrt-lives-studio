export type MusicalKey =
  | 'C'
  | 'C#'
  | 'D'
  | 'D#'
  | 'E'
  | 'F'
  | 'F#'
  | 'G'
  | 'G#'
  | 'A'
  | 'A#'
  | 'B';

export type MusicalScale = 'major' | 'minor' | 'bolero' | 'chromatic';

export interface AutoTuneSettings {
  enabled: boolean;
  key: MusicalKey;
  scale: MusicalScale;
  retuneSpeed: number; // 0 (gentle natural) to 1 (instant pro pop/singer lock)
  strength: number; // 0 to 1 (how strongly pitch is pulled to target note)
}

export const MUSICAL_KEYS: MusicalKey[] = [
  'C',
  'C#',
  'D',
  'D#',
  'E',
  'F',
  'F#',
  'G',
  'G#',
  'A',
  'A#',
  'B',
];

export const SCALE_INTERVALS: Record<MusicalScale, number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  bolero: [0, 2, 3, 5, 7, 8, 10, 11], // Minor + harmonic leading tone (classic Vietnamese Bolero)
  chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
};

export const SCALE_LABELS: Record<MusicalScale, string> = {
  major: 'Trưởng (Major)',
  minor: 'Thứ (Minor)',
  bolero: 'Bolero / Trữ Tình',
  chromatic: 'Tự do (Chromatic)',
};

export function freqToMidi(freqHz: number): number {
  return 69 + 12 * Math.log2(freqHz / 440);
}

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function midiToNoteName(midi: number): string {
  const rounded = Math.round(midi);
  const note = MUSICAL_KEYS[((rounded % 12) + 12) % 12];
  const octave = Math.floor(rounded / 12) - 1;
  return `${note}${octave}`;
}

/**
 * Quantizes a detected singing frequency to the nearest valid note in the chosen Key + Scale.
 */
export function quantizeFrequencyToScale(
  freqHz: number,
  key: MusicalKey,
  scale: MusicalScale
): {
  detectedNote: string;
  targetNote: string;
  targetFreqHz: number;
  centsOff: number;
  pitchRatio: number;
} {
  const rawMidi = freqToMidi(freqHz);
  const keyOffset = MUSICAL_KEYS.indexOf(key);
  const intervals = SCALE_INTERVALS[scale];

  const baseOctave = Math.floor(rawMidi / 12) - 1;
  let bestMidi = Math.round(rawMidi);
  let bestDist = Infinity;

  for (let oct = baseOctave - 1; oct <= baseOctave + 2; oct++) {
    for (const iv of intervals) {
      const candidate = (oct + 1) * 12 + keyOffset + iv;
      const dist = Math.abs(candidate - rawMidi);
      if (dist < bestDist) {
        bestDist = dist;
        bestMidi = candidate;
      }
    }
  }

  const targetFreqHz = midiToFreq(bestMidi);
  const centsOff = Math.round((rawMidi - bestMidi) * 100);
  const pitchRatio = Math.max(0.75, Math.min(1.33, targetFreqHz / freqHz));

  return {
    detectedNote: midiToNoteName(rawMidi),
    targetNote: midiToNoteName(bestMidi),
    targetFreqHz,
    centsOff,
    pitchRatio,
  };
}
