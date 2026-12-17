export type SkinId =
  | 'dj-pro-deck'
  | 'modern-stage'
  | 'winamp-classic'
  | 'jarguar-amply'
  | 'vangso-rack'
  | 'wmp-capsule'
  | 'hifi-tower'
  | 'boombox-party'
  | 'braun-daylight'
  | 'cyberpunk-hud'
  | 'windowshade-mini';

export type SkinShapeMode =
  | 'dj-pro-deck' // 0. Pioneer DJ Controller: RGB Wave + Center 2-Ch Fader Mixer + Jog Wheel + 8 RGB Pads
  | 'modern-split' // 1. Modern 2-col 60/40 glass
  | 'winamp-stack' // 2. Sharp metallic bevelled Winamp 2.9 vertical rack + green LCD
  | 'amply-faceplate' // 3. Brushed gold/black Jarguar amp chassis with 4 screws, Tone strip ON TOP
  | 'rackmount-ears' // 4. 19" Pro Studio Rack with left/right mounting ears & screw holes
  | 'wmp-orb-capsule' // 5. Liquid-chrome rounded-[48px] WMP 9/10 capsule shell
  | 'hifi-tower' // 6. Centered 3-tier JetAudio / Hi-Fi Stereo Tower
  | 'boombox-speakers' // 7. Wide Boombox with 2 pulsing circular speaker grilles left & right
  | 'braun-turntable' // 8. Minimal Daylight matte ivory chassis, Tone left + spinning vinyl badge
  | 'cyberpunk-chamfer' // 9. Cut-corner sci-fi polygon HUD cockpit
  | 'windowshade-bar'; // 10. Floating ultra-compact AIMP/Winamp docked deck

export interface SkinConfig {
  id: SkinId;
  name: string;
  eraTag: string;
  subtitle: string;
  layout: SkinShapeMode;
  isLight?: boolean;
  // Swatch preview colors
  previewBg: string;
  previewCard: string;
  previewAccent: string;
  // Applied Tailwind classes
  appBgClass: string;
  headerClass: string;
  panelClass: string;
  subCardClass: string;
  textPrimaryClass: string;
  textMutedClass: string;
  accentBgClass: string;
  accentTextClass: string;
  accentBorderClass: string;
  glowColorHex: string;
  radiusClass: string;
}

export const SKINS: SkinConfig[] = [
  {
    id: 'dj-pro-deck',
    name: '0. Pioneer DJ Pro Deck',
    eraTag: 'DJ CONTROLLER',
    subtitle: 'Bàn DJ 2 Deck • Mâm xoay Jog Wheel, Fader dọc LED, 8 phím RGB & Còi DJ',
    layout: 'dj-pro-deck',
    previewBg: '#07090e',
    previewCard: '#111622',
    previewAccent: '#06b6d4',
    appBgClass: 'bg-[#07090e] text-slate-100',
    headerClass: 'border-cyan-500/20 bg-[#0b0f18]/95',
    panelClass: 'border-white/10 bg-[#101521]/90 rounded-2xl',
    subCardClass: 'border-white/[0.07] bg-[#090d16]/90 rounded-xl',
    textPrimaryClass: 'text-white',
    textMutedClass: 'text-slate-400',
    accentBgClass: 'bg-cyan-400 text-slate-950',
    accentTextClass: 'text-cyan-400',
    accentBorderClass: 'border-cyan-400/60 bg-cyan-400/15',
    glowColorHex: '#06b6d4',
    radiusClass: 'rounded-2xl',
  },
  {
    id: 'modern-stage',
    name: '1. Modern Stage',
    eraTag: '2026 GLASS',
    subtitle: 'Bo tròn hiện đại • 2 cột 60/40 kiểu Apple Sing',
    layout: 'modern-split',
    previewBg: '#09090b',
    previewCard: '#18181b',
    previewAccent: '#f59e0b',
    appBgClass: 'bg-zinc-950 text-zinc-100',
    headerClass: 'border-white/[0.06] bg-zinc-950/85',
    panelClass: 'border-white/[0.07] bg-zinc-900/55 rounded-3xl',
    subCardClass: 'border-white/[0.06] bg-zinc-950/70 rounded-2xl',
    textPrimaryClass: 'text-white',
    textMutedClass: 'text-zinc-400',
    accentBgClass: 'bg-amber-500 text-zinc-950',
    accentTextClass: 'text-amber-400',
    accentBorderClass: 'border-amber-500/60 bg-amber-500/15',
    glowColorHex: '#f59e0b',
    radiusClass: 'rounded-3xl',
  },
  {
    id: 'winamp-classic',
    name: '2. Winamp Classic 2.9',
    eraTag: '1999 LEGEND',
    subtitle: 'Khung kim loại góc vuông 3D • Màn LCD xanh lá xếp tầng',
    layout: 'winamp-stack',
    previewBg: '#1c212b',
    previewCard: '#040d08',
    previewAccent: '#22c55e',
    appBgClass: 'bg-[#12161f] text-emerald-50 font-mono',
    headerClass: 'border-slate-600 bg-[#2a3140]',
    panelClass: 'skin-winamp-chassis rounded-none',
    subCardClass: 'skin-winamp-lcd rounded-none',
    textPrimaryClass: 'text-emerald-300',
    textMutedClass: 'text-slate-400',
    accentBgClass: 'bg-emerald-400 text-slate-950',
    accentTextClass: 'text-emerald-400',
    accentBorderClass: 'border-emerald-400/70 bg-emerald-500/15',
    glowColorHex: '#22c55e',
    radiusClass: 'rounded-none',
  },
  {
    id: 'jarguar-amply',
    name: '3. Jarguar PA-203N',
    eraTag: 'AMPLY CỔ ĐIỂN',
    subtitle: 'Mặt phay xước 4 ốc vít • Bảng chỉnh Âm Ly nằm ngang phía trên',
    layout: 'amply-faceplate',
    previewBg: '#14110e',
    previewCard: '#211c17',
    previewAccent: '#eab308',
    appBgClass: 'bg-[#0e0c0a] text-amber-50',
    headerClass: 'border-yellow-600/35 bg-[#1a1612]/95',
    panelClass: 'skin-brushed-gold rounded-xl',
    subCardClass: 'border-yellow-600/25 bg-[#100d0a]/90 rounded-lg',
    textPrimaryClass: 'text-amber-50',
    textMutedClass: 'text-amber-200/55',
    accentBgClass: 'bg-yellow-500 text-stone-950',
    accentTextClass: 'text-yellow-400',
    accentBorderClass: 'border-yellow-500/60 bg-yellow-500/15',
    glowColorHex: '#eab308',
    radiusClass: 'rounded-xl',
  },
  {
    id: 'vangso-rack',
    name: '4. Vang Số X5 Rack 19"',
    eraTag: 'PRO RACKMOUNT',
    subtitle: 'Tai bắt tủ máy 2 bên • Mặt máy Vang Số LED xanh dương',
    layout: 'rackmount-ears',
    previewBg: '#060c17',
    previewCard: '#0c192e',
    previewAccent: '#38bdf8',
    appBgClass: 'bg-[#050a12] text-sky-50',
    headerClass: 'border-sky-500/25 bg-[#091426]/95',
    panelClass: 'border-sky-500/30 bg-[#0b172b]/90 rounded-md',
    subCardClass: 'border-sky-400/20 bg-[#050d1a]/90 rounded',
    textPrimaryClass: 'text-sky-50',
    textMutedClass: 'text-sky-300/60',
    accentBgClass: 'bg-sky-400 text-slate-950',
    accentTextClass: 'text-sky-400',
    accentBorderClass: 'border-sky-400/60 bg-sky-500/15',
    glowColorHex: '#38bdf8',
    radiusClass: 'rounded-md',
  },
  {
    id: 'wmp-capsule',
    name: '5. Media Player 9 Chrome',
    eraTag: '2003 LIQUID',
    subtitle: 'Vỏ con nhộng bo cong 48px • Ánh kim xanh Sapphire cổ điển',
    layout: 'wmp-orb-capsule',
    previewBg: '#0c1528',
    previewCard: '#1b2e52',
    previewAccent: '#60a5fa',
    appBgClass: 'bg-[#070d1a] text-blue-50',
    headerClass: 'border-blue-400/25 bg-[#0e1b33]/90',
    panelClass: 'skin-wmp-capsule rounded-[44px]',
    subCardClass: 'border-blue-300/20 bg-[#0a1324]/80 rounded-3xl',
    textPrimaryClass: 'text-blue-50',
    textMutedClass: 'text-blue-200/60',
    accentBgClass: 'bg-blue-400 text-slate-950',
    accentTextClass: 'text-blue-300',
    accentBorderClass: 'border-blue-400/60 bg-blue-500/20',
    glowColorHex: '#60a5fa',
    radiusClass: 'rounded-[44px]',
  },
  {
    id: 'hifi-tower',
    name: '6. JetAudio Hi-Fi Tower',
    eraTag: 'DÀN THÁP 3 TẦNG',
    subtitle: 'Dàn âm thanh đứng giữa màn hình • Xếp chồng 3 thớt sang trọng',
    layout: 'hifi-tower',
    previewBg: '#0b0a14',
    previewCard: '#181529',
    previewAccent: '#c084fc',
    appBgClass: 'bg-[#090812] text-purple-50',
    headerClass: 'border-purple-500/25 bg-[#120f21]/95',
    panelClass: 'border-purple-400/25 bg-[#151226]/90 rounded-2xl',
    subCardClass: 'border-purple-400/15 bg-[#0c0a17]/90 rounded-xl',
    textPrimaryClass: 'text-white',
    textMutedClass: 'text-purple-200/60',
    accentBgClass: 'bg-purple-400 text-slate-950',
    accentTextClass: 'text-purple-300',
    accentBorderClass: 'border-purple-400/60 bg-purple-500/15',
    glowColorHex: '#c084fc',
    radiusClass: 'rounded-2xl',
  },
  {
    id: 'boombox-party',
    name: '7. Boombox Loa Kéo',
    eraTag: '2 LOA CÂN XỨNG',
    subtitle: 'Hình dáng máy Boombox với 2 màng loa bass nhún theo nhạc 2 bên',
    layout: 'boombox-speakers',
    previewBg: '#170a07',
    previewCard: '#2b130d',
    previewAccent: '#f97316',
    appBgClass: 'bg-[#140806] text-orange-50',
    headerClass: 'border-orange-500/30 bg-[#1f0d09]/95',
    panelClass: 'border-orange-500/30 bg-[#23100b]/90 rounded-[32px]',
    subCardClass: 'border-orange-400/20 bg-[#170907]/85 rounded-2xl',
    textPrimaryClass: 'text-white',
    textMutedClass: 'text-orange-200/60',
    accentBgClass: 'bg-orange-500 text-zinc-950',
    accentTextClass: 'text-orange-400',
    accentBorderClass: 'border-orange-500/60 bg-orange-500/20',
    glowColorHex: '#f97316',
    radiusClass: 'rounded-[32px]',
  },
  {
    id: 'braun-daylight',
    name: '8. Braun Vinyl Daylight',
    eraTag: 'RETRO SÁNG',
    subtitle: 'Phong cách đầu đĩa than trắng kem • Bảng Tone ở trái + Đĩa quay',
    layout: 'braun-turntable',
    isLight: true,
    previewBg: '#ecebe4',
    previewCard: '#ffffff',
    previewAccent: '#ea580c',
    appBgClass: 'bg-[#ecebe4] text-zinc-900',
    headerClass: 'border-zinc-300 bg-[#f6f5f0]/95',
    panelClass: 'border-zinc-300 bg-white shadow-md rounded-2xl',
    subCardClass: 'border-zinc-200 bg-[#f6f5f0] rounded-xl',
    textPrimaryClass: 'text-zinc-900',
    textMutedClass: 'text-zinc-500',
    accentBgClass: 'bg-orange-600 text-white',
    accentTextClass: 'text-orange-600',
    accentBorderClass: 'border-orange-500/60 bg-orange-50',
    glowColorHex: '#fb923c',
    radiusClass: 'rounded-2xl',
  },
  {
    id: 'cyberpunk-hud',
    name: '9. Cyberpunk Cockpit',
    eraTag: 'VÁT GÓC SCI-FI',
    subtitle: 'Khung vát góc đa giác độc lạ • Viền neon Cyan/Pink tương lai',
    layout: 'cyberpunk-chamfer',
    previewBg: '#060714',
    previewCard: '#10122c',
    previewAccent: '#22d3ee',
    appBgClass: 'bg-[#050612] text-cyan-50',
    headerClass: 'border-cyan-400/30 bg-[#090b21]/95',
    panelClass: 'skin-chamfer border border-cyan-400/35 bg-[#0d102b]/90',
    subCardClass: 'border-pink-500/25 bg-[#07081a]/90 rounded-none',
    textPrimaryClass: 'text-cyan-50',
    textMutedClass: 'text-cyan-200/60',
    accentBgClass: 'bg-cyan-400 text-slate-950',
    accentTextClass: 'text-cyan-300',
    accentBorderClass: 'border-cyan-400/70 bg-cyan-400/15',
    glowColorHex: '#22d3ee',
    radiusClass: 'rounded-none',
  },
  {
    id: 'windowshade-mini',
    name: '10. AIMP Floating Deck',
    eraTag: 'MINI DOCK',
    subtitle: 'Thanh phát nhạc nổi thu gọn • Tiết kiệm diện tích mở song song',
    layout: 'windowshade-bar',
    previewBg: '#121216',
    previewCard: '#1f1f26',
    previewAccent: '#a78bfa',
    appBgClass: 'bg-[#0e0e11] text-zinc-100',
    headerClass: 'border-violet-500/20 bg-[#16161c]/95',
    panelClass: 'border-violet-400/20 bg-[#191921]/95 rounded-2xl shadow-2xl',
    subCardClass: 'border-white/10 bg-[#111116]/90 rounded-xl',
    textPrimaryClass: 'text-zinc-100',
    textMutedClass: 'text-zinc-400',
    accentBgClass: 'bg-violet-400 text-zinc-950',
    accentTextClass: 'text-violet-300',
    accentBorderClass: 'border-violet-400/60 bg-violet-400/15',
    glowColorHex: '#a78bfa',
    radiusClass: 'rounded-2xl',
  },
];

export function getSkinById(id: SkinId): SkinConfig {
  return SKINS.find((s) => s.id === id) ?? SKINS[0];
}
