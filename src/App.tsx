import React, { useEffect, useState } from 'react';
import { Disc3, Music, Sliders, Smartphone } from 'lucide-react';
import { audioEngine } from './audio/WebAudioEngine';
import { CommercialModal } from './components/CommercialModal';
import { DeviceBluetoothModal } from './components/DeviceBluetoothModal';
import { KaraokeStage } from './components/KaraokeStage';
import { PhoneMicModal } from './components/PhoneMicModal';
import { SkinChassisLayout } from './components/SkinChassisLayout';
import { SkinPickerModal } from './components/SkinPickerModal';
import { ToneControlPanel } from './components/ToneControlPanel';
import { TopBar } from './components/TopBar';
import { UpdateModal } from './components/UpdateModal';
import { getSkinById } from './data/skins';
import { useStudioStore } from './store/useStudioStore';
import type { AudioDeviceItem, MeterFrame, RecordingMode } from './types/audio';
import { detectBluetoothHfpConflict } from './utils/bluetoothGuard';
import {
  checkGithubUpdate,
  getSavedGithubRepo,
  type UpdateCheckResult,
} from './utils/updater';

const INITIAL_METER: MeterFrame = {
  micLevel: 0,
  musicLevel: 0,
  masterLevel: 0,
  feedbackGuardActive: false,
  spectrum: new Array(32).fill(0),
};

export function App() {
  const { workingPreset, deviceProfile, activeSkinId, addRecording } = useStudioStore();
  const skin = getSkinById(activeSkinId);

  const [mobileTab, setMobileTab] = useState<'stage' | 'tone' | 'dj'>('stage');
  const [micActive, setMicActive] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [devices, setDevices] = useState<AudioDeviceItem[]>([]);

  const [recording, setRecording] = useState(false);
  const [recordMode, setRecordMode] = useState<RecordingMode>('mix');
  const [recordElapsedSec, setRecordElapsedSec] = useState(0);

  const [meterFrame, setMeterFrame] = useState<MeterFrame>(INITIAL_METER);
  const [phoneMicOpen, setPhoneMicOpen] = useState(false);
  const [phoneMicConnected, setPhoneMicConnected] = useState(false);
  const [devicesOpen, setDevicesOpen] = useState(false);
  const [skinsOpen, setSkinsOpen] = useState(false);
  const [updateOpen, setUpdateOpen] = useState(false);
  const [updateResult, setUpdateResult] = useState<UpdateCheckResult | null>(null);
  const [updateBannerDismissed, setUpdateBannerDismissed] = useState(false);
  const [commercialOpen, setCommercialOpen] = useState(false);

  // Automatic silent background update check on app startup (Android + Windows)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void checkGithubUpdate(getSavedGithubRepo())
        .then((res) => {
          setUpdateResult(res);
        })
        .catch(() => {
          // Silent ignore if offline
        });
    }, 2200);
    return () => window.clearTimeout(timer);
  }, []);

  // Sync TonePreset -> AudioEngine
  useEffect(() => {
    audioEngine.applyPreset(workingPreset);
  }, [workingPreset]);

  // Sync DeviceProfile -> AudioEngine
  useEffect(() => {
    void audioEngine.applyDeviceProfile(deviceProfile);
  }, [deviceProfile]);

  // Restart mic if input device or AEC changes while live
  useEffect(() => {
    if (!micActive) return;
    void audioEngine
      .startMic(deviceProfile.inputDeviceId, deviceProfile.aecEnabled)
      .catch((err: unknown) => {
        setMicError(err instanceof Error ? err.message : 'Không thể chuyển thiết bị micro.');
      });
  }, [deviceProfile.inputDeviceId, deviceProfile.aecEnabled]); // eslint-disable-line react-hooks/exhaustive-deps

  // Real-time MeterFrame polling
  useEffect(() => {
    let rafId = 0;
    let lastTick = 0;
    const loop = (ts: number) => {
      if (ts - lastTick >= 50) {
        setMeterFrame(audioEngine.getMeterFrame());
        lastTick = ts;
      }
      rafId = window.requestAnimationFrame(loop);
    };
    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  // Recording timer
  useEffect(() => {
    if (!recording) {
      setRecordElapsedSec(0);
      return;
    }
    const id = window.setInterval(() => setRecordElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [recording]);

  const refreshDevices = async () => {
    try {
      const list = await audioEngine.listAudioDevices();
      setDevices(list);
    } catch {
      // Ignore before permission grant
    }
  };

  useEffect(() => {
    void refreshDevices();
  }, []);

  const handleToggleMic = async () => {
    setMicError(null);
    if (micActive) {
      audioEngine.stopMic();
      setMicActive(false);
      return;
    }
    try {
      await audioEngine.startMic(deviceProfile.inputDeviceId, deviceProfile.aecEnabled);
      setMicActive(true);
      await refreshDevices();
    } catch (err: unknown) {
      setMicError(
        err instanceof Error
          ? err.message
          : 'Không thể bật Micro. Hãy kiểm tra quyền Micro trên trình duyệt.'
      );
      setMicActive(false);
    }
  };

  const handleToggleRecord = async () => {
    if (recording) {
      const result = await audioEngine.stopRecording();
      setRecording(false);
      if (result) {
        const url = URL.createObjectURL(result.blob);
        const now = new Date();
        const label = `Bản thu ${now.getHours().toString().padStart(2, '0')}:${now
          .getMinutes()
          .toString()
          .padStart(2, '0')}`;
        addRecording({
          id: `rec-${Date.now()}`,
          name: label,
          mode: recordMode,
          durationSec: result.durationSec,
          createdAt: now.toISOString(),
          presetName: workingPreset.name,
          ampModel: workingPreset.ampModel,
          mimeType: result.mimeType,
          url,
          sizeBytes: result.blob.size,
        });
      }
      return;
    }

    try {
      setMicError(null);
      // Auto-enable microphone if user taps "Thu Âm" directly without turning on Mic first
      if (!audioEngine.isMicActive()) {
        await audioEngine.startMic(deviceProfile.inputDeviceId, deviceProfile.aecEnabled);
        setMicActive(true);
      }
      await audioEngine.startRecording(recordMode);
      setRecording(true);
    } catch (err: unknown) {
      setMicError(err instanceof Error ? err.message : 'Không thể bắt đầu thu âm.');
    }
  };

  const selectedInput = devices.find(
    (d) => d.kind === 'audioinput' && d.deviceId === deviceProfile.inputDeviceId
  );
  const selectedOutput = devices.find(
    (d) => d.kind === 'audiooutput' && d.deviceId === deviceProfile.outputDeviceId
  );
  const hfpConflict = detectBluetoothHfpConflict(selectedInput, selectedOutput);

  return (
    <div
      className={`flex min-h-screen lg:h-screen lg:overflow-hidden flex-col transition-colors duration-200 pb-20 lg:pb-0 ${skin.appBgClass}`}
    >
      <TopBar
        skin={skin}
        micActive={micActive || phoneMicConnected}
        phoneMicConnected={phoneMicConnected}
        hasUpdate={Boolean(updateResult?.hasUpdate)}
        micError={micError}
        recording={recording}
        recordElapsedSec={recordElapsedSec}
        feedbackGuardActive={meterFrame.feedbackGuardActive}
        hasHfpConflict={hfpConflict.hasConflict}
        hfpMessage={hfpConflict.message}
        onToggleMic={() => void handleToggleMic()}
        onToggleRecord={() => void handleToggleRecord()}
        onOpenPhoneMic={() => setPhoneMicOpen(true)}
        onOpenDevices={() => {
          void refreshDevices();
          setDevicesOpen(true);
        }}
        onOpenSkins={() => setSkinsOpen(true)}
        onOpenUpdate={() => setUpdateOpen(true)}
        onOpenCommercial={() => setCommercialOpen(true)}
      />

      {/* Automatic Update Available Banner (pops up automatically on Android & Windows) */}
      {updateResult?.hasUpdate && !updateBannerDismissed && (
        <div className="shrink-0 border-b border-emerald-500/30 bg-emerald-950/80 px-4 py-2 text-xs text-emerald-100">
          <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-2">
            <span className="font-semibold">
              🚀 Đã có bản mới <strong>v{updateResult.latestVersion}</strong> trên GitHub!
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setUpdateOpen(true)}
                className="rounded-full bg-emerald-400 px-3 py-1 text-[11px] font-extrabold text-zinc-950 hover:bg-emerald-300 cursor-pointer"
              >
                Cập nhật ngay
              </button>
              <button
                type="button"
                onClick={() => setUpdateBannerDismissed(true)}
                className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] text-emerald-200 hover:bg-white/20 cursor-pointer"
              >
                Để sau
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 10 Unique Classic-Player Chassis & Layout Shapes */}
      <SkinChassisLayout
        skin={skin}
        meterFrame={meterFrame}
        presetName={workingPreset.name}
        mobileTab={mobileTab}
        stageNode={
          <KaraokeStage
            meterFrame={meterFrame}
            skin={skin}
            onOpenSources={() => {
              void refreshDevices();
              setDevicesOpen(true);
            }}
          />
        }
        toneNode={
          <ToneControlPanel
            skin={skin}
            autoTuneStatus={meterFrame.autoTuneStatus}
            recording={recording}
            recordMode={recordMode}
            recordElapsedSec={recordElapsedSec}
            onChangeRecordMode={setRecordMode}
            onToggleRecord={() => void handleToggleRecord()}
            onOpenDevices={() => {
              void refreshDevices();
              setDevicesOpen(true);
            }}
          />
        }
      />

      {/* Mobile / Android Ergonomic 4-Tab Bottom Bar (with Safe-Area Inset) */}
      <nav
        className={`fixed bottom-0 left-0 right-0 z-40 grid grid-cols-4 border-t backdrop-blur-xl safe-bottom lg:hidden ${skin.headerClass}`}
      >
        <button
          type="button"
          onClick={() => setMobileTab('stage')}
          className={`flex flex-col items-center justify-center gap-0.5 py-2.5 text-[11px] font-bold ${
            mobileTab === 'stage' ? skin.accentTextClass : skin.textMutedClass
          }`}
        >
          <Music className="h-4 w-4" />
          Karaoke
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('tone')}
          className={`flex flex-col items-center justify-center gap-0.5 py-2.5 text-[11px] font-bold ${
            mobileTab === 'tone' ? skin.accentTextClass : skin.textMutedClass
          }`}
        >
          <Sliders className="h-4 w-4" />
          Tone & Auto
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('dj')}
          className={`flex flex-col items-center justify-center gap-0.5 py-2.5 text-[11px] font-bold ${
            mobileTab === 'dj' ? skin.accentTextClass : skin.textMutedClass
          }`}
        >
          <Disc3 className="h-4 w-4" />
          DJ & Trống
        </button>
        <button
          type="button"
          onClick={() => setPhoneMicOpen(true)}
          className={`flex flex-col items-center justify-center gap-0.5 py-2.5 text-[11px] font-bold ${
            phoneMicConnected ? 'text-emerald-400' : skin.textMutedClass
          }`}
        >
          <Smartphone className={`h-4 w-4 ${phoneMicConnected ? 'animate-pulse' : ''}`} />
          {phoneMicConnected ? 'Mic: LIVE' : 'Mic ĐT'}
        </button>
      </nav>

      <PhoneMicModal
        open={phoneMicOpen}
        onConnectionChange={setPhoneMicConnected}
        onClose={() => setPhoneMicOpen(false)}
      />

      <SkinPickerModal open={skinsOpen} onClose={() => setSkinsOpen(false)} />

      <DeviceBluetoothModal
        open={devicesOpen}
        devices={devices}
        supportsOutputSelection={audioEngine.supportsOutputSelection()}
        onRefreshDevices={() => void refreshDevices()}
        onClose={() => setDevicesOpen(false)}
      />

      <UpdateModal
        open={updateOpen}
        initialResult={updateResult}
        onUpdateFound={(res) => setUpdateResult(res)}
        onClose={() => setUpdateOpen(false)}
      />

      <CommercialModal open={commercialOpen} onClose={() => setCommercialOpen(false)} />
    </div>
  );
}

export default App;
