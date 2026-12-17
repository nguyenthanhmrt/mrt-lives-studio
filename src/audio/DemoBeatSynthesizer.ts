/**
 * Synthesizes pleasant, zero-dependency karaoke demo backing tracks (Bolero & Pop)
 * directly into a stereo AudioBuffer so users can test pitch-shift, vocal reverb,
 * Bluetooth amp simulation, and recording immediately.
 */
export function synthesizeDemoBeat(
  ctx: BaseAudioContext,
  style: 'bolero' | 'pop'
): AudioBuffer {
  const sampleRate = ctx.sampleRate || 44100;
  const bpm = style === 'bolero' ? 78 : 112;
  const beatSec = 60 / bpm;
  const bars = 8;
  const totalSec = bars * 4 * beatSec;
  const length = Math.floor(sampleRate * totalSec);
  const buffer = ctx.createBuffer(2, length, sampleRate);
  const left = buffer.getChannelData(0);
  const right = buffer.getChannelData(1);

  // Chord progressions (MIDI notes)
  const chords =
    style === 'bolero'
      ? [
          [45, 57, 60, 64], // Am
          [45, 57, 60, 64], // Am
          [50, 57, 62, 65], // Dm
          [50, 57, 62, 65], // Dm
          [40, 56, 59, 64], // E7
          [40, 56, 59, 64], // E7
          [45, 57, 60, 64], // Am
          [40, 56, 59, 64], // E7 turnaround
        ]
      : [
          [48, 60, 64, 67], // C
          [43, 59, 62, 67], // G
          [45, 57, 60, 64], // Am
          [41, 57, 60, 65], // F
          [48, 60, 64, 67], // C
          [43, 59, 62, 67], // G
          [41, 57, 60, 65], // F
          [43, 59, 62, 67], // G
        ];

  const midiToFreq = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

  for (let i = 0; i < length; i++) {
    const t = i / sampleRate;
    const beatPos = t / beatSec;
    const barIdx = Math.min(bars - 1, Math.floor(beatPos / 4));
    const beatInBar = beatPos % 4;
    const chord = chords[barIdx];

    // 1. Warm electric piano / nylon guitar pad
    let padL = 0;
    let padR = 0;
    const noteEnv = Math.exp(-((beatInBar % 1) * (style === 'bolero' ? 2.4 : 3.2)));
    for (let n = 1; n < chord.length; n++) {
      const f = midiToFreq(chord[n]);
      const fundamental = Math.sin(2 * Math.PI * f * t);
      const harmonic = 0.25 * Math.sin(2 * Math.PI * f * 2 * t);
      const val = (fundamental + harmonic) * (0.06 + 0.08 * noteEnv);
      const pan = n === 1 ? 0.35 : n === 2 ? 0.5 : 0.65;
      padL += val * (1 - pan);
      padR += val * pan;
    }

    // 2. Bassline (Bolero: 1 & 3.5; Pop: 1, 2.5, 3)
    const bassFreq = midiToFreq(chord[0]);
    const bassTrigger =
      style === 'bolero'
        ? beatInBar < 0.7 || (beatInBar >= 2.5 && beatInBar < 3.2)
          ? Math.exp(-((beatInBar < 1 ? beatInBar : beatInBar - 2.5) * 4.5))
          : 0
        : Math.exp(-((beatInBar % 1) * 5.0));
    const bass = Math.sin(2 * Math.PI * bassFreq * t) * 0.16 * bassTrigger;

    // 3. Soft kick drum on beats 1 and 3
    const kickPhase = beatInBar % 2;
    const kickEnv = kickPhase < 0.18 ? Math.exp(-kickPhase * 28) : 0;
    const kickPitch = 55 + 85 * Math.exp(-kickPhase * 40);
    const kick = Math.sin(2 * Math.PI * kickPitch * kickPhase) * 0.22 * kickEnv;

    // 4. Gentle rimshot / snare pulse on beats 2 and 4
    const snarePhase = (beatInBar + 1) % 2;
    const snareEnv = snarePhase < 0.09 ? Math.exp(-snarePhase * 45) : 0;
    const snare = Math.sin(2 * Math.PI * 1850 * t) * Math.sin(2 * Math.PI * 310 * t) * 0.08 * snareEnv;

    left[i] = Math.max(-0.9, Math.min(0.9, padL + bass + kick + snare));
    right[i] = Math.max(-0.9, Math.min(0.9, padR + bass + kick + snare));
  }

  return buffer;
}

export const DEMO_LRC_LYRICS: Record<'bolero' | 'pop', string> = {
  bolero: `[00:00.50]♪ Nhạc dạo Bolero Mẫu (Am - Dm - E7 - Am) ♪
[00:03.20]Thử giọng hát của bạn với âm ly Jarguar 203N
[00:06.40]Điều chỉnh Echo và Reverb theo chất giọng tự nhiên
[00:09.60]Kéo nút Tăng / Giảm Tông để đổi tone nhạc ngay lập tức
[00:12.80]Kết nối loa Bluetooth và bật chế độ Bù Trễ ở tab Âm ly BT
[00:16.00]Nhấn nút Thu Âm để lưu lại bản hát trọn vẹn của bạn ♪`,
  pop: `[00:00.40]♪ Beat Nhạc Trẻ Mẫu (C - G - Am - F • 112 BPM) ♪
[00:02.60]Chọn preset Nhạc Trẻ Sáng Giọng với Vang Số X5
[00:05.00]Cảm nhận giọng hát sáng rõ và bay nhẹ trên nền nhạc
[00:07.50]Thử nút So sánh A/B để nghe sự khác biệt giữa 2 tone
[00:10.00]Bạn cũng có thể nạp file MP3/MP4 hoặc mở YouTube Karaoke ♪`,
};
