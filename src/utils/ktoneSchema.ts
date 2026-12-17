import type { AmpModelId, PresetCategory, TonePreset, VoiceType } from '../types/audio';

const VALID_AMP_MODELS: AmpModelId[] = ['jarguar203n', 'vangsoX5', 'loakeoDsp', 'studioDirect'];
const VALID_CATEGORIES: PresetCategory[] = ['bolero', 'pop', 'remix', 'studio', 'mc', 'custom'];
const VALID_VOICE_TYPES: VoiceType[] = ['male', 'female', 'universal'];

function clamp(val: unknown, min: number, max: number, fallback: number): number {
  const num = typeof val === 'number' && Number.isFinite(val) ? val : fallback;
  return Math.min(max, Math.max(min, num));
}

function asBool(val: unknown, fallback: boolean): boolean {
  return typeof val === 'boolean' ? val : fallback;
}

function asString(val: unknown, fallback: string, maxLen = 120): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  return trimmed ? trimmed.slice(0, maxLen) : fallback;
}

export function serializeKtone(preset: TonePreset): string {
  // Explicitly pick only portable TonePreset v1 fields — never serialize device/BT fields
  const clean: TonePreset = {
    schemaVersion: 1,
    id: preset.id,
    name: preset.name,
    description: preset.description,
    category: preset.category,
    voiceType: preset.voiceType,
    tags: preset.tags,
    favorite: preset.favorite,
    author: preset.author,
    createdAt: preset.createdAt,
    micGain: clamp(preset.micGain, 0, 2.5, 1.1),
    noiseGateThreshold: clamp(preset.noiseGateThreshold, -70, -20, -50),
    eq: {
      bass: clamp(preset.eq.bass, -12, 12, 0),
      mid: clamp(preset.eq.mid, -12, 12, 0),
      treble: clamp(preset.eq.treble, -12, 12, 0),
    },
    compressor: {
      enabled: asBool(preset.compressor.enabled, true),
      threshold: clamp(preset.compressor.threshold, -40, 0, -20),
      ratio: clamp(preset.compressor.ratio, 1, 12, 4),
    },
    echo: {
      enabled: asBool(preset.echo.enabled, true),
      mix: clamp(preset.echo.mix, 0, 1, 0.3),
      delayMs: clamp(preset.echo.delayMs, 80, 500, 210),
      feedback: clamp(preset.echo.feedback, 0, 0.88, 0.38),
      hiCutHz: clamp(preset.echo.hiCutHz, 1500, 10000, 4800),
    },
    reverb: {
      enabled: asBool(preset.reverb.enabled, true),
      mix: clamp(preset.reverb.mix, 0, 1, 0.3),
      decaySec: clamp(preset.reverb.decaySec, 0.4, 4.5, 2.0),
      preDelayMs: clamp(preset.reverb.preDelayMs, 0, 80, 20),
      brightness: clamp(preset.reverb.brightness, 0, 1, 0.6),
    },
    ampModel: VALID_AMP_MODELS.includes(preset.ampModel) ? preset.ampModel : 'jarguar203n',
    ampWarmth: clamp(preset.ampWarmth, 0, 1, 0.45),
    bassBoost: clamp(preset.bassBoost, 0, 12, 2.0),
  };

  return JSON.stringify(clean, null, 2);
}

export function parseAndValidateKtone(
  jsonText: string
): { ok: true; preset: TonePreset } | { ok: false; error: string } {
  let raw: unknown;
  try {
    raw = JSON.parse(jsonText);
  } catch {
    return { ok: false, error: 'File .ktone.json không đúng định dạng JSON hợp lệ.' };
  }

  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Cấu trúc file .ktone.json không hợp lệ.' };
  }

  const obj = raw as Record<string, unknown>;
  if (obj.schemaVersion !== 1) {
    return {
      ok: false,
      error: `Phiên bản file tone không được hỗ trợ (yêu cầu schemaVersion: 1).`,
    };
  }

  if (typeof obj.name !== 'string' || !obj.name.trim()) {
    return { ok: false, error: 'File tone thiếu tên preset (name).' };
  }

  const eq = (obj.eq && typeof obj.eq === 'object' ? obj.eq : {}) as Record<string, unknown>;
  const comp = (obj.compressor && typeof obj.compressor === 'object'
    ? obj.compressor
    : {}) as Record<string, unknown>;
  const echo = (obj.echo && typeof obj.echo === 'object' ? obj.echo : {}) as Record<string, unknown>;
  const reverb = (obj.reverb && typeof obj.reverb === 'object'
    ? obj.reverb
    : {}) as Record<string, unknown>;

  const rawCategory = obj.category as PresetCategory;
  const rawVoice = obj.voiceType as VoiceType;
  const rawAmp = obj.ampModel as AmpModelId;

  const tags = Array.isArray(obj.tags)
    ? obj.tags
        .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
        .slice(0, 8)
        .map((t) => t.trim().slice(0, 24))
    : ['Imported'];

  const preset: TonePreset = {
    schemaVersion: 1,
    id: `imported-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: asString(obj.name, 'Tone Nhập Khẩu', 60),
    description: asString(obj.description, 'Preset được nhập từ file .ktone.json', 200),
    category: VALID_CATEGORIES.includes(rawCategory) ? rawCategory : 'custom',
    voiceType: VALID_VOICE_TYPES.includes(rawVoice) ? rawVoice : 'universal',
    tags,
    favorite: asBool(obj.favorite, false),
    author: asString(obj.author, 'Cộng đồng', 50),
    createdAt:
      typeof obj.createdAt === 'string' && !Number.isNaN(Date.parse(obj.createdAt))
        ? obj.createdAt
        : new Date().toISOString(),
    micGain: clamp(obj.micGain, 0, 2.5, 1.1),
    noiseGateThreshold: clamp(obj.noiseGateThreshold, -70, -20, -50),
    eq: {
      bass: clamp(eq.bass, -12, 12, 0),
      mid: clamp(eq.mid, -12, 12, 0),
      treble: clamp(eq.treble, -12, 12, 0),
    },
    compressor: {
      enabled: asBool(comp.enabled, true),
      threshold: clamp(comp.threshold, -40, 0, -20),
      ratio: clamp(comp.ratio, 1, 12, 4),
    },
    echo: {
      enabled: asBool(echo.enabled, true),
      mix: clamp(echo.mix, 0, 1, 0.3),
      delayMs: clamp(echo.delayMs, 80, 500, 210),
      feedback: clamp(echo.feedback, 0, 0.88, 0.38),
      hiCutHz: clamp(echo.hiCutHz, 1500, 10000, 4800),
    },
    reverb: {
      enabled: asBool(reverb.enabled, true),
      mix: clamp(reverb.mix, 0, 1, 0.3),
      decaySec: clamp(reverb.decaySec, 0.4, 4.5, 2.0),
      preDelayMs: clamp(reverb.preDelayMs, 0, 80, 20),
      brightness: clamp(reverb.brightness, 0, 1, 0.6),
    },
    ampModel: VALID_AMP_MODELS.includes(rawAmp) ? rawAmp : 'jarguar203n',
    ampWarmth: clamp(obj.ampWarmth, 0, 1, 0.45),
    bassBoost: clamp(obj.bassBoost, 0, 12, 2.0),
  };

  return { ok: true, preset };
}
