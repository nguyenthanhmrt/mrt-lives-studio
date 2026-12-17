import { describe, it, expect, beforeEach } from 'vitest';
import { useStudioStore } from './useStudioStore';

describe('useStudioStore', () => {
  beforeEach(() => {
    useStudioStore.getState().resetStoreForTests();
  });

  it('initializes with 8 default presets and preserves Bluetooth deviceProfile when switching or importing presets', () => {
    const store = useStudioStore.getState();
    expect(store.presets).toHaveLength(8);

    // Calibrate Bluetooth latency and safety limiter
    store.updateDeviceProfile((d) => {
      d.bluetoothMode.syncOffsetMs = 275;
      d.bluetoothMode.safetyLimiterEnabled = true;
      d.roomAntiFeedback.notches[0].frequency = 3100;
      return d;
    });

    // Switch preset
    store.selectPreset(store.presets[3].id);
    expect(useStudioStore.getState().deviceProfile.bluetoothMode.syncOffsetMs).toBe(275);

    // Import a hostile .ktone.json attempting to override Bluetooth fields
    const res = store.importKtoneJson(
      JSON.stringify({
        schemaVersion: 1,
        name: 'Tone Chợ Trời',
        echo: { enabled: true, mix: 0.4, delayMs: 220, feedback: 0.4, hiCutHz: 4500 },
        bluetoothMode: { enabled: false, syncOffsetMs: 0, safetyLimiterEnabled: false },
      })
    );
    expect(res.ok).toBe(true);
    expect(useStudioStore.getState().deviceProfile.bluetoothMode.syncOffsetMs).toBe(275);
    expect(useStudioStore.getState().deviceProfile.bluetoothMode.safetyLimiterEnabled).toBe(true);
    expect(useStudioStore.getState().deviceProfile.roomAntiFeedback.notches[0].frequency).toBe(3100);
  });

  it('supports A/B slot comparison independently', () => {
    const store = useStudioStore.getState();
    const initialA = store.workingPreset.echo.mix;

    store.switchAbSlot('B');
    store.updateWorkingPreset((p) => ({ ...p, echo: { ...p.echo, mix: 0.77 } }));
    expect(useStudioStore.getState().workingPreset.echo.mix).toBe(0.77);

    store.switchAbSlot('A');
    expect(useStudioStore.getState().workingPreset.echo.mix).toBe(initialA);

    store.switchAbSlot('B');
    expect(useStudioStore.getState().workingPreset.echo.mix).toBe(0.77);
  });

  it('handles CRUD and prevents deleting the final remaining preset', () => {
    const store = useStudioStore.getState();
    const created = store.saveWorkingAsNew('Tone Phòng Khách');
    expect(useStudioStore.getState().presets).toHaveLength(9);
    expect(created.name).toBe('Tone Phòng Khách');

    store.deletePreset(created.id);
    expect(useStudioStore.getState().presets).toHaveLength(8);

    // Delete down to 1
    while (useStudioStore.getState().presets.length > 1) {
      const id = useStudioStore.getState().presets[0].id;
      expect(useStudioStore.getState().deletePreset(id)).toBe(true);
    }
    const lastId = useStudioStore.getState().presets[0].id;
    expect(useStudioStore.getState().deletePreset(lastId)).toBe(false);
    expect(useStudioStore.getState().presets).toHaveLength(1);
  });
});
