import { create } from 'zustand';
import type { DeviceProfile, RecordingItem, TonePreset } from '../types/audio';
import { DEFAULT_DEVICE_PROFILE, DEFAULT_PRESETS } from '../data/defaultPresets';
import type { SkinId } from '../data/skins';
import { parseAndValidateKtone, serializeKtone } from '../utils/ktoneSchema';

const STORAGE_PRESETS_KEY = 'vangviet_presets_v1';
const STORAGE_DEVICE_KEY = 'vangviet_device_v1';
const STORAGE_SKIN_KEY = 'mrt_lives_skin_v1';

export interface YouTubeQueueItem {
  id: string;
  videoId: string;
  title: string;
}

function loadStoredSkin(): SkinId {
  try {
    const val = localStorage.getItem(STORAGE_SKIN_KEY);
    if (val) return val as SkinId;
  } catch {
    // ignore
  }
  return 'dj-pro-deck';
}

function loadStoredPresets(): TonePreset[] {
  try {
    const raw = localStorage.getItem(STORAGE_PRESETS_KEY);
    if (!raw) return structuredClone(DEFAULT_PRESETS);
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) return parsed as TonePreset[];
  } catch {
    // Fallback to defaults
  }
  return structuredClone(DEFAULT_PRESETS);
}

function loadStoredDeviceProfile(): DeviceProfile {
  try {
    const raw = localStorage.getItem(STORAGE_DEVICE_KEY);
    if (!raw) return structuredClone(DEFAULT_DEVICE_PROFILE);
    const parsed = JSON.parse(raw) as Partial<DeviceProfile>;
    return {
      ...structuredClone(DEFAULT_DEVICE_PROFILE),
      ...parsed,
      bluetoothMode: {
        ...DEFAULT_DEVICE_PROFILE.bluetoothMode,
        ...(parsed.bluetoothMode ?? {}),
      },
      roomAntiFeedback: {
        ...DEFAULT_DEVICE_PROFILE.roomAntiFeedback,
        ...(parsed.roomAntiFeedback ?? {}),
      },
    };
  } catch {
    return structuredClone(DEFAULT_DEVICE_PROFILE);
  }
}

function savePresets(presets: TonePreset[]): void {
  try {
    localStorage.setItem(STORAGE_PRESETS_KEY, JSON.stringify(presets));
  } catch {
    // Ignore storage quota errors
  }
}

function saveDeviceProfile(profile: DeviceProfile): void {
  try {
    localStorage.setItem(STORAGE_DEVICE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors
  }
}

export interface StudioState {
  presets: TonePreset[];
  activePresetId: string;
  workingPreset: TonePreset;
  abSlot: 'A' | 'B';
  slotAPreset: TonePreset;
  slotBPreset: TonePreset;
  deviceProfile: DeviceProfile;
  recordings: RecordingItem[];
  activeSkinId: SkinId;
  youtubeQueue: YouTubeQueueItem[];

  selectPreset: (id: string) => void;
  setSkin: (skinId: SkinId) => void;
  addToYouTubeQueue: (item: YouTubeQueueItem) => void;
  removeFromYouTubeQueue: (id: string) => void;
  clearYouTubeQueue: () => void;
  updateWorkingPreset: (updater: (draft: TonePreset) => TonePreset) => void;
  saveWorkingAsNew: (name: string) => TonePreset;
  overwriteActivePreset: () => void;
  duplicatePreset: (id: string) => TonePreset | null;
  deletePreset: (id: string) => boolean;
  toggleFavorite: (id: string) => void;
  switchAbSlot: (slot: 'A' | 'B') => void;
  copyAToB: () => void;
  importKtoneJson: (jsonText: string) => { ok: true; preset: TonePreset } | { ok: false; error: string };
  exportActiveKtoneJson: () => string;

  updateDeviceProfile: (updater: (draft: DeviceProfile) => DeviceProfile) => void;

  addRecording: (item: RecordingItem) => void;
  renameRecording: (id: string, name: string) => void;
  deleteRecording: (id: string) => void;
  resetStoreForTests: () => void;
}

const initialPresets = loadStoredPresets();
const initialActive = initialPresets[0] ?? structuredClone(DEFAULT_PRESETS[0]);
const initialSecondary = initialPresets[1] ?? structuredClone(initialActive);

export const useStudioStore = create<StudioState>((set, get) => ({
  presets: initialPresets,
  activePresetId: initialActive.id,
  workingPreset: structuredClone(initialActive),
  abSlot: 'A',
  slotAPreset: structuredClone(initialActive),
  slotBPreset: structuredClone(initialSecondary),
  deviceProfile: loadStoredDeviceProfile(),
  recordings: [],
  activeSkinId: loadStoredSkin(),
  youtubeQueue: [
    { id: 'demo-yt-1', videoId: 'lTRiuFIWV54', title: 'Beat Lofi Chill Test (Mẫu YouTube)' },
  ],

  setSkin: (skinId) => {
    try {
      localStorage.setItem(STORAGE_SKIN_KEY, skinId);
    } catch {
      // ignore
    }
    set({ activeSkinId: skinId });
  },

  addToYouTubeQueue: (item) => {
    set((state) => ({ youtubeQueue: [...state.youtubeQueue, item] }));
  },

  removeFromYouTubeQueue: (id) => {
    set((state) => ({ youtubeQueue: state.youtubeQueue.filter((q) => q.id !== id) }));
  },

  clearYouTubeQueue: () => {
    set({ youtubeQueue: [] });
  },

  selectPreset: (id) => {
    const found = get().presets.find((p) => p.id === id);
    if (!found) return;
    const cloned = structuredClone(found);
    set((state) => ({
      activePresetId: found.id,
      workingPreset: cloned,
      slotAPreset: state.abSlot === 'A' ? structuredClone(cloned) : state.slotAPreset,
      slotBPreset: state.abSlot === 'B' ? structuredClone(cloned) : state.slotBPreset,
    }));
  },

  updateWorkingPreset: (updater) => {
    set((state) => {
      const updated = updater(structuredClone(state.workingPreset));
      return {
        workingPreset: updated,
        slotAPreset: state.abSlot === 'A' ? structuredClone(updated) : state.slotAPreset,
        slotBPreset: state.abSlot === 'B' ? structuredClone(updated) : state.slotBPreset,
      };
    });
  },

  saveWorkingAsNew: (name) => {
    const cleanName = name.trim() || 'Tone Tự Chỉnh';
    const newPreset: TonePreset = {
      ...structuredClone(get().workingPreset),
      id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      category: 'custom',
      author: 'Bạn',
      createdAt: new Date().toISOString(),
    };
    const nextPresets = [newPreset, ...get().presets];
    savePresets(nextPresets);
    set((state) => ({
      presets: nextPresets,
      activePresetId: newPreset.id,
      workingPreset: structuredClone(newPreset),
      slotAPreset: state.abSlot === 'A' ? structuredClone(newPreset) : state.slotAPreset,
      slotBPreset: state.abSlot === 'B' ? structuredClone(newPreset) : state.slotBPreset,
    }));
    return newPreset;
  },

  overwriteActivePreset: () => {
    const { presets, activePresetId, workingPreset } = get();
    const nextPresets = presets.map((p) =>
      p.id === activePresetId ? { ...structuredClone(workingPreset), id: activePresetId } : p
    );
    savePresets(nextPresets);
    set({ presets: nextPresets });
  },

  duplicatePreset: (id) => {
    const found = get().presets.find((p) => p.id === id);
    if (!found) return null;
    const copy: TonePreset = {
      ...structuredClone(found),
      id: `copy-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: `${found.name} (Bản sao)`,
      createdAt: new Date().toISOString(),
    };
    const nextPresets = [copy, ...get().presets];
    savePresets(nextPresets);
    set({
      presets: nextPresets,
      activePresetId: copy.id,
      workingPreset: structuredClone(copy),
    });
    return copy;
  },

  deletePreset: (id) => {
    const { presets, activePresetId } = get();
    if (presets.length <= 1) return false;
    const nextPresets = presets.filter((p) => p.id !== id);
    savePresets(nextPresets);
    const nextActive =
      activePresetId === id ? structuredClone(nextPresets[0]) : get().workingPreset;
    set({
      presets: nextPresets,
      activePresetId: activePresetId === id ? nextPresets[0].id : activePresetId,
      workingPreset: nextActive,
    });
    return true;
  },

  toggleFavorite: (id) => {
    const nextPresets = get().presets.map((p) =>
      p.id === id ? { ...p, favorite: !p.favorite } : p
    );
    savePresets(nextPresets);
    set((state) => ({
      presets: nextPresets,
      workingPreset:
        state.activePresetId === id
          ? { ...state.workingPreset, favorite: !state.workingPreset.favorite }
          : state.workingPreset,
    }));
  },

  switchAbSlot: (slot) => {
    const state = get();
    if (state.abSlot === slot) return;
    const target = slot === 'A' ? state.slotAPreset : state.slotBPreset;
    set({
      abSlot: slot,
      workingPreset: structuredClone(target),
      activePresetId: target.id,
    });
  },

  copyAToB: () => {
    const state = get();
    const src = structuredClone(state.workingPreset);
    set({
      slotAPreset: state.abSlot === 'A' ? src : state.slotAPreset,
      slotBPreset: state.abSlot === 'A' ? structuredClone(src) : state.slotBPreset,
    });
  },

  importKtoneJson: (jsonText) => {
    const res = parseAndValidateKtone(jsonText);
    if (!res.ok) return res;
    const nextPresets = [res.preset, ...get().presets];
    savePresets(nextPresets);
    set((state) => ({
      presets: nextPresets,
      activePresetId: res.preset.id,
      workingPreset: structuredClone(res.preset),
      slotAPreset: state.abSlot === 'A' ? structuredClone(res.preset) : state.slotAPreset,
      slotBPreset: state.abSlot === 'B' ? structuredClone(res.preset) : state.slotBPreset,
    }));
    return res;
  },

  exportActiveKtoneJson: () => serializeKtone(get().workingPreset),

  updateDeviceProfile: (updater) => {
    set((state) => {
      const next = updater(structuredClone(state.deviceProfile));
      saveDeviceProfile(next);
      return { deviceProfile: next };
    });
  },

  addRecording: (item) => {
    set((state) => ({ recordings: [item, ...state.recordings] }));
  },

  renameRecording: (id, name) => {
    const clean = name.trim();
    if (!clean) return;
    set((state) => ({
      recordings: state.recordings.map((r) => (r.id === id ? { ...r, name: clean } : r)),
    }));
  },

  deleteRecording: (id) => {
    const target = get().recordings.find((r) => r.id === id);
    if (target?.url) {
      try {
        URL.revokeObjectURL(target.url);
      } catch {
        // Ignore
      }
    }
    set((state) => ({ recordings: state.recordings.filter((r) => r.id !== id) }));
  },

  resetStoreForTests: () => {
    localStorage.removeItem(STORAGE_PRESETS_KEY);
    localStorage.removeItem(STORAGE_DEVICE_KEY);
    const freshPresets = structuredClone(DEFAULT_PRESETS);
    set({
      presets: freshPresets,
      activePresetId: freshPresets[0].id,
      workingPreset: structuredClone(freshPresets[0]),
      abSlot: 'A',
      slotAPreset: structuredClone(freshPresets[0]),
      slotBPreset: structuredClone(freshPresets[1]),
      deviceProfile: structuredClone(DEFAULT_DEVICE_PROFILE),
      recordings: [],
    });
  },
}));
