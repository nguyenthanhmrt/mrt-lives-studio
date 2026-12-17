export type DjModel2026Id =
  | 'xdj-az'
  | 'opus-quad'
  | 'ddj-flx10'
  | 'rane-system-one'
  | 'prime-4-plus'
  | 'xone-96';

export interface DjModel2026Meta {
  id: DjModel2026Id;
  brand: string;
  name: string;
  badge: string;
  tagline: string;
  accentHex: string;
  secondaryHex: string;
  chassisClass: string;
  jogRingClass: string;
  jogLabel: string;
  defaultResonanceQ: number;
  highlightFeature: 'color-fx' | 'luxury-warm' | 'stems' | 'motorized' | 'xy-pad' | 'vcf-analog';
}

export const DJ_MODELS_2026: DjModel2026Meta[] = [
  {
    id: 'xdj-az',
    brand: 'AlphaTheta',
    name: 'XDJ-AZ',
    badge: 'CLUB 2026',
    tagline: 'Chuẩn Club CDJ-3000 + DJM-A9 • Sound Color FX mượt mà',
    accentHex: '#06b6d4',
    secondaryHex: '#f8fafc',
    chassisClass: 'border-cyan-500/30 bg-gradient-to-b from-[#111725] to-[#090d16]',
    jogRingClass: 'border-cyan-400/70',
    jogLabel: 'CDJ-3000 JOG',
    defaultResonanceQ: 2.0,
    highlightFeature: 'color-fx',
  },
  {
    id: 'opus-quad',
    brand: 'AlphaTheta',
    name: 'OPUS-QUAD',
    badge: 'LUXURY LOUNGE',
    tagline: 'Đen mờ + Vàng đồng óc chó • Tối ưu loa Bluetooth phòng khách',
    accentHex: '#d97706',
    secondaryHex: '#fde68a',
    chassisClass: 'border-amber-600/40 bg-gradient-to-b from-[#1b1510] to-[#0e0b08]',
    jogRingClass: 'border-amber-400/80',
    jogLabel: 'OPUS GOLD JOG',
    defaultResonanceQ: 1.5,
    highlightFeature: 'luxury-warm',
  },
  {
    id: 'ddj-flx10',
    brand: 'AlphaTheta',
    name: 'DDJ-FLX10',
    badge: 'STEMS MASTER',
    tagline: 'Tách Stem 3 lớp (Lời / Bass-Trống / Nhạc) trực tiếp trên Mixer',
    accentHex: '#38bdf8',
    secondaryHex: '#c084fc',
    chassisClass: 'border-sky-400/35 bg-gradient-to-b from-[#101829] to-[#080c16]',
    jogRingClass: 'border-sky-400/80',
    jogLabel: 'FLX10 STEM JOG',
    defaultResonanceQ: 1.8,
    highlightFeature: 'stems',
  },
  {
    id: 'rane-system-one',
    brand: 'RANE',
    name: 'SYSTEM ONE',
    badge: 'MOTORIZED 2026',
    tagline: 'Mâm đĩa cơ xoay kiểu Vinyl thật + Stem Split + Crossfader gắt',
    accentHex: '#ef4444',
    secondaryHex: '#f4f4f5',
    chassisClass: 'border-rose-500/35 bg-gradient-to-b from-[#1c1315] to-[#0d090a]',
    jogRingClass: 'border-rose-500/80',
    jogLabel: 'MOTORIZED 7"',
    defaultResonanceQ: 2.4,
    highlightFeature: 'motorized',
  },
  {
    id: 'prime-4-plus',
    brand: 'Denon DJ',
    name: 'PRIME 4+',
    badge: 'ENGINE TOUCH',
    tagline: 'Bàn rê cảm ứng XY Touch FX Pad • Quét Filter + Vang bằng 1 ngón tay',
    accentHex: '#10b981',
    secondaryHex: '#38bdf8',
    chassisClass: 'border-emerald-500/35 bg-gradient-to-b from-[#0e1b18] to-[#070e0c]',
    jogRingClass: 'border-emerald-400/80',
    jogLabel: 'ENGINE OS JOG',
    defaultResonanceQ: 2.2,
    highlightFeature: 'xy-pad',
  },
  {
    id: 'xone-96',
    brand: 'Allen & Heath',
    name: 'XONE:96',
    badge: 'ANALOG VCF',
    tagline: 'Chất âm Analog Anh Quốc • Bộ lọc VCF Resonance cực ấm cho Bolero',
    accentHex: '#a1a1aa',
    secondaryHex: '#f59e0b',
    chassisClass: 'border-zinc-500/40 bg-gradient-to-b from-[#23252a] to-[#131418]',
    jogRingClass: 'border-zinc-300/70',
    jogLabel: 'XONE ANALOG',
    defaultResonanceQ: 4.5,
    highlightFeature: 'vcf-analog',
  },
];

export function getDjModel2026(id: DjModel2026Id): DjModel2026Meta {
  return DJ_MODELS_2026.find((m) => m.id === id) ?? DJ_MODELS_2026[0];
}
