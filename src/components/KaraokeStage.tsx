import React, { useEffect, useRef, useState } from 'react';
import {
  FileAudio,
  FileText,
  Laptop,
  ListMusic,
  Loader2,
  Mic,
  MicOff,
  Minus,
  Music,
  Pause,
  Play,
  Plus,
  Search,
  SkipForward,
  Sparkles,
  Trash2,
  Tv,
  Volume2,
} from 'lucide-react';
import { audioEngine } from '../audio/WebAudioEngine';
import { DEMO_LRC_LYRICS } from '../audio/DemoBeatSynthesizer';
import type { SkinConfig } from '../data/skins';
import { useStudioStore } from '../store/useStudioStore';
import type { LrcLine, MeterFrame } from '../types/audio';
import { extractYouTubeVideoId } from '../utils/bluetoothGuard';
import { getActiveLrcIndex, parseLrc } from '../utils/lrcParser';
import { searchYouTubeKaraokeUnified } from '../utils/nativeBridge';

interface KaraokeStageProps {
  meterFrame: MeterFrame;
  skin: SkinConfig;
  onOpenSources: () => void;
}

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem.toString().padStart(2, '0')}`;
}

export const KaraokeStage: React.FC<KaraokeStageProps> = ({
  meterFrame,
  skin,
  onOpenSources,
}) => {
  const {
    deviceProfile,
    workingPreset,
    youtubeQueue,
    addToYouTubeQueue,
    removeFromYouTubeQueue,
  } = useStudioStore();
  const [sourceTab, setSourceTab] = useState<'local' | 'youtube'>('local');

  const [trackMode, setTrackMode] = useState<'none' | 'demo' | 'file'>('none');
  const [trackTitle, setTrackTitle] = useState<string>('Chọn beat hoặc mở file để bắt đầu hát');
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [isVideoFile, setIsVideoFile] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  const [musicVolume, setMusicVolume] = useState(0.75);
  const [pitch, setPitch] = useState(0);
  const [tempo, setTempo] = useState(1.0);
  const [vocalCut, setVocalCut] = useState(false);
  const [lrcLines, setLrcLines] = useState<LrcLine[]>([]);

  // Live YouTube & Fast In-App Search state
  const [ytQuery, setYtQuery] = useState('');
  const [ytVideoId, setYtVideoId] = useState<string | null>(youtubeQueue[0]?.videoId ?? null);
  const [ytResults, setYtResults] = useState<
    { videoId: string; title: string; channel: string; duration: string; thumbnail: string }[]
  >([]);
  const [ytSearching, setYtSearching] = useState(false);
  const [ytSearchErr, setYtSearchErr] = useState<string | null>(null);
  const [voiceListening, setVoiceListening] = useState(false);
  const speechRecRef = useRef<{ stop: () => void } | null>(null);

  const handleToggleVoiceSearch = () => {
    if (voiceListening && speechRecRef.current) {
      speechRecRef.current.stop();
      setVoiceListening(false);
      return;
    }

    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;

    if (!SpeechRec) {
      setYtSearchErr('Trình duyệt không hỗ trợ tìm kiếm giọng nói (hãy dùng Chrome hoặc Edge).');
      return;
    }

    setYtSearchErr(null);
    const rec = new SpeechRec() as {
      lang: string;
      interimResults: boolean;
      maxAlternatives: number;
      onresult: ((ev: { results: { [i: number]: { [j: number]: { transcript: string } } } }) => void) | null;
      onerror: ((ev: { error: string }) => void) | null;
      onend: (() => void) | null;
      start: () => void;
      stop: () => void;
    };
    rec.lang = 'vi-VN';
    rec.interimResults = false;
    rec.maxAlternatives = 1;

    rec.onresult = (ev) => {
      const spoken = ev.results?.[0]?.[0]?.transcript?.trim();
      if (spoken) {
        setYtQuery(spoken);
        void handleYouTubeSearchOrPlay(spoken);
      }
    };
    rec.onerror = (ev) => {
      setVoiceListening(false);
      if (ev.error !== 'no-speech' && ev.error !== 'aborted') {
        setYtSearchErr(`Không nhận được giọng nói (${ev.error}). Hãy nói rõ tên bài hát vào micro.`);
      }
    };
    rec.onend = () => {
      setVoiceListening(false);
      speechRecRef.current = null;
    };

    speechRecRef.current = rec;
    setVoiceListening(true);
    rec.start();
  };

  const mediaRef = useRef<HTMLVideoElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const lrcInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (trackMode !== 'demo') return;
    const id = window.setInterval(() => {
      const st = audioEngine.getDemoPlaybackState();
      setPlaying(st.playing);
      setCurrentTime(st.currentTime);
      setDuration(st.duration);
    }, 100);
    return () => window.clearInterval(id);
  }, [trackMode]);

  const handleLoadDemo = async (style: 'bolero' | 'pop') => {
    setSourceTab('local');
    if (mediaRef.current) mediaRef.current.pause();
    const info = await audioEngine.loadDemoBeat(style);
    setTrackMode('demo');
    setTrackTitle(info.title);
    setDuration(info.durationSec);
    setCurrentTime(0);
    setLrcLines(parseLrc(DEMO_LRC_LYRICS[style]));
    audioEngine.playDemo();
    setPlaying(true);
  };

  const handleLocalFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSourceTab('local');
    audioEngine.pauseDemo();

    if (fileUrl) URL.revokeObjectURL(fileUrl);
    const nextUrl = URL.createObjectURL(file);
    setFileUrl(nextUrl);
    setIsVideoFile(file.type.startsWith('video/'));
    setTrackMode('file');
    setTrackTitle(file.name.replace(/\.[^.]+$/, ''));
    setPlaying(false);
    setCurrentTime(0);

    window.setTimeout(async () => {
      if (mediaRef.current) {
        await audioEngine.attachMediaElement(mediaRef.current);
        await mediaRef.current.play().catch(() => {});
        setPlaying(true);
      }
    }, 60);
    e.target.value = '';
  };

  const handleLrcFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setLrcLines(parseLrc(text));
    e.target.value = '';
  };

  const handleTogglePlay = async () => {
    if (trackMode === 'demo') {
      if (playing) {
        audioEngine.pauseDemo();
        setPlaying(false);
      } else {
        audioEngine.playDemo();
        setPlaying(true);
      }
    } else if (trackMode === 'file' && mediaRef.current) {
      await audioEngine.attachMediaElement(mediaRef.current);
      if (mediaRef.current.paused) {
        await mediaRef.current.play();
        setPlaying(true);
      } else {
        mediaRef.current.pause();
        setPlaying(false);
      }
    }
  };

  const handleSeek = (val: number) => {
    setCurrentTime(val);
    if (trackMode === 'demo') {
      audioEngine.seekDemo(val);
    } else if (trackMode === 'file' && mediaRef.current) {
      mediaRef.current.currentTime = val;
    }
  };

  const updatePitch = (delta: number) => {
    const next = Math.max(-6, Math.min(6, pitch + delta));
    setPitch(next);
    audioEngine.setPitchSemitones(next);
  };

  const handleYouTubeSearchOrPlay = async (customQuery?: string) => {
    const q = (customQuery ?? ytQuery).trim();
    if (!q) return;
    setYtSearchErr(null);

    // If user pasted a direct YouTube URL or 11-char ID, play immediately!
    const directId = extractYouTubeVideoId(q);
    if (directId) {
      setYtVideoId(directId);
      if (!youtubeQueue.some((item) => item.videoId === directId)) {
        addToYouTubeQueue({
          id: `yt-${Date.now()}`,
          videoId: directId,
          title: `YouTube Karaoke (${directId})`,
        });
      }
      setYtQuery('');
      return;
    }

    setYtSearching(true);
    try {
      const results = await searchYouTubeKaraokeUnified(q);
      if (results.length > 0) {
        setYtResults(results);
      } else {
        setYtResults([]);
        setYtSearchErr('Không tìm thấy bài phù hợp — thử từ khóa ngắn hơn (vd: Duyên Phận Bolero).');
      }
    } catch {
      setYtSearchErr('Không thể kết nối bộ tìm kiếm YouTube. Bạn vẫn có thể dán link trực tiếp.');
    } finally {
      setYtSearching(false);
    }
  };

  const handleSelectYtResult = (
    item: { videoId: string; title: string },
    mode: 'play' | 'queue'
  ) => {
    if (mode === 'play') setYtVideoId(item.videoId);
    if (!youtubeQueue.some((q) => q.videoId === item.videoId)) {
      addToYouTubeQueue({
        id: `yt-${Date.now()}-${item.videoId}`,
        videoId: item.videoId,
        title: item.title,
      });
    }
  };

  const handlePlayNextYouTube = () => {
    if (youtubeQueue.length === 0) return;
    const idx = youtubeQueue.findIndex((q) => q.videoId === ytVideoId);
    const next = youtubeQueue[(idx + 1) % youtubeQueue.length];
    if (next) setYtVideoId(next.videoId);
  };

  const activeLrcIndex = getActiveLrcIndex(
    lrcLines,
    currentTime,
    deviceProfile.bluetoothMode.enabled ? deviceProfile.bluetoothMode.syncOffsetMs : 0
  );

  const glowOpacity = skin.isLight ? 0.06 : 0.08 + Math.min(0.26, meterFrame.masterLevel * 0.35);
  return (
    <section
      className={`relative flex h-full min-h-0 flex-col justify-between overflow-y-auto border transition-colors ${skin.panelClass} p-3 sm:p-4`}
    >
      {/* Ambient Stage Glow */}
      <div
        className="pointer-events-none absolute -top-24 left-1/2 h-72 w-96 -translate-x-1/2 rounded-full blur-[120px] transition-opacity duration-150"
        style={{ backgroundColor: skin.glowColorHex, opacity: glowOpacity }}
      />

      {/* Top Stage Header */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
        <div className={`flex items-center gap-1 rounded-full border p-1 ${skin.subCardClass}`}>
          <button
            type="button"
            onClick={() => setSourceTab('local')}
            className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
              sourceTab === 'local' ? skin.accentBgClass : skin.textMutedClass
            }`}
          >
            Sân Khấu Beat
          </button>
          <button
            type="button"
            onClick={() => setSourceTab('youtube')}
            className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
              sourceTab === 'youtube' ? 'bg-rose-500 text-white' : skin.textMutedClass
            }`}
          >
            <Tv className="h-3.5 w-3.5" />
            YouTube Live
          </button>
        </div>

        {/* Quick Picks */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => void handleLoadDemo('bolero')}
            className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${skin.accentBorderClass} ${skin.accentTextClass}`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Beat Bolero
          </button>
          <button
            type="button"
            onClick={() => void handleLoadDemo('pop')}
            className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${skin.subCardClass} ${skin.textPrimaryClass}`}
          >
            <Sparkles className={`h-3.5 w-3.5 ${skin.accentTextClass}`} />
            Beat Nhạc Trẻ
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${skin.subCardClass} ${skin.textPrimaryClass}`}
          >
            <FileAudio className="h-3.5 w-3.5 opacity-70" />
            Mở File
          </button>
          <button
            type="button"
            onClick={() => lrcInputRef.current?.click()}
            className={`flex items-center gap-1 rounded-full border px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${skin.subCardClass} ${skin.textMutedClass}`}
          >
            <FileText className="h-3.5 w-3.5" />
            .LRC
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*,video/*"
            onChange={(e) => void handleLocalFileChange(e)}
            className="hidden"
          />
          <input
            ref={lrcInputRef}
            type="file"
            accept=".lrc,.txt"
            onChange={(e) => void handleLrcFileChange(e)}
            className="hidden"
          />
        </div>
      </div>

      {/* Center Stage Hero */}
      <div className="relative z-10 my-2 flex flex-1 min-h-0 flex-col items-center justify-center">
        {sourceTab === 'youtube' ? (
          <div className="w-full space-y-3">
            {/* Fast Unified In-App Search + Direct Link Input */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleYouTubeSearchOrPlay();
              }}
              className="flex gap-1.5"
            >
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 opacity-50" />
                <input
                  type="text"
                  value={ytQuery}
                  onChange={(e) => setYtQuery(e.target.value)}
                  placeholder={
                    voiceListening
                      ? 'Đang nghe giọng nói của bạn (VD: "Duyên Phận tone nam")...'
                      : 'Gõ tên bài hát, nói bằng Micro hoặc dán link YouTube...'
                  }
                  className={`w-full rounded-xl border py-2 pl-9 pr-3 text-xs outline-none ${skin.subCardClass} ${skin.textPrimaryClass}`}
                />
              </div>
              <button
                type="button"
                onClick={handleToggleVoiceSearch}
                title="Tìm bài hát bằng giọng nói (Tiếng Việt)"
                className={`flex shrink-0 items-center gap-1 rounded-xl border px-3 py-2 text-xs font-bold transition cursor-pointer ${
                  voiceListening
                    ? 'border-rose-400 bg-rose-500 text-white animate-pulse'
                    : `${skin.subCardClass} ${skin.accentTextClass}`
                }`}
              >
                {voiceListening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                <span className="hidden sm:inline">{voiceListening ? 'Đang nghe...' : 'Giọng nói'}</span>
              </button>
              <button
                type="submit"
                disabled={ytSearching}
                className="flex shrink-0 items-center gap-1.5 rounded-xl bg-rose-500 px-4 py-2 text-xs font-bold text-white hover:bg-rose-400 disabled:opacity-60 cursor-pointer"
              >
                {ytSearching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
                Tìm nhanh
              </button>
            </form>

            {/* 1-Click Genre Search Chips */}
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { label: 'Bolero Tone Nam', q: 'karaoke bolero tone nam hay nhat' },
                { label: 'Bolero Tone Nữ', q: 'karaoke bolero tone nu hay nhat' },
                { label: 'Nhạc Trẻ Hot', q: 'karaoke nhac tre hot 2026' },
                { label: 'Remix Sôi Động', q: 'karaoke remix nhac song' },
                { label: 'Song Ca Nam Nữ', q: 'karaoke song ca nam nu bolero' },
              ].map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() => {
                    setYtQuery(chip.label);
                    void handleYouTubeSearchOrPlay(chip.q);
                  }}
                  className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold transition cursor-pointer ${skin.subCardClass} ${skin.textMutedClass} hover:opacity-100`}
                >
                  {chip.label}
                </button>
              ))}
            </div>

            {ytSearchErr && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-[11px] text-rose-300">
                {ytSearchErr}
              </div>
            )}

            {/* Clean No-Cookie Live Embed (Always stays at top) */}
            {ytVideoId ? (
              <iframe
                key={ytVideoId}
                title="MRT LIVES STUDIO YouTube Karaoke"
                src={`https://www.youtube-nocookie.com/embed/${ytVideoId}?autoplay=1&rel=0&modestbranding=1&iv_load_policy=3&playsinline=1`}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="aspect-video w-full rounded-2xl border border-white/10 bg-black shadow-lg"
              />
            ) : (
              <div className="flex aspect-video flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 p-6 text-center">
                <Tv className="mb-2 h-9 w-9 opacity-50" />
                <p className={`text-sm font-semibold ${skin.textPrimaryClass}`}>
                  Gõ tên bài hát phía trên hoặc dán link YouTube Karaoke để phát ngay
                </p>
              </div>
            )}

            {/* Instant Search Results List (Moved Below Video Player) */}
            {ytResults.length > 0 && (
              <div className={`max-h-56 space-y-1.5 overflow-y-auto rounded-2xl border p-2.5 ${skin.subCardClass}`}>
                <div className={`px-1 pb-1 text-[11px] font-bold ${skin.textMutedClass}`}>
                  Kết quả tìm kiếm ({ytResults.length} bài)
                </div>
                {ytResults.map((item) => (
                  <div
                    key={item.videoId}
                    className="flex items-center justify-between gap-2.5 rounded-xl p-1.5 hover:bg-white/5 transition"
                  >
                    <img
                      src={item.thumbnail}
                      alt={item.title}
                      className="h-11 w-20 shrink-0 rounded-lg object-cover bg-black"
                    />
                    <div className="min-w-0 flex-1">
                      <div className={`line-clamp-1 text-xs font-bold ${skin.textPrimaryClass}`}>
                        {item.title}
                      </div>
                      <div className={`text-[10px] ${skin.textMutedClass}`}>
                        {item.channel} • {item.duration}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleSelectYtResult(item, 'play')}
                        className="rounded-lg bg-rose-500 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-rose-400 cursor-pointer"
                      >
                        Hát ngay
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSelectYtResult(item, 'queue')}
                        className={`rounded-lg border px-2 py-1 text-[10px] font-semibold cursor-pointer ${skin.panelClass} ${skin.textPrimaryClass}`}
                        title="Thêm vào hàng đợi"
                      >
                        + Chờ
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Queue + Route Tab Audio Shortcut */}
            <div className={`rounded-2xl border p-3 space-y-2 ${skin.subCardClass}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className={`flex items-center gap-1.5 text-xs font-bold ${skin.textPrimaryClass}`}>
                  <ListMusic className={`h-3.5 w-3.5 ${skin.accentTextClass}`} />
                  Hàng đợi Karaoke ({youtubeQueue.length} bài)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handlePlayNextYouTube}
                    disabled={youtubeQueue.length === 0}
                    className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold cursor-pointer disabled:opacity-40 ${skin.accentBgClass}`}
                  >
                    <SkipForward className="h-3 w-3" /> Bài tiếp theo
                  </button>
                  <button
                    type="button"
                    onClick={onOpenSources}
                    className={`flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${skin.accentBorderClass} ${skin.accentTextClass}`}
                    title="Bắt âm thanh Tab YouTube vào Mixer để thu âm & ra loa Bluetooth"
                  >
                    <Laptop className="h-3 w-3" /> Bắt âm thanh PC/Tab
                  </button>
                </div>
              </div>

              {youtubeQueue.length > 0 && (
                <div className="flex gap-1.5 overflow-x-auto pb-1">
                  {youtubeQueue.map((item) => {
                    const isPlaying = item.videoId === ytVideoId;
                    return (
                      <div
                        key={item.id}
                        className={`flex shrink-0 items-center gap-2 rounded-xl border px-2.5 py-1.5 text-xs ${
                          isPlaying ? skin.accentBorderClass : 'border-white/10'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setYtVideoId(item.videoId)}
                          className={`max-w-[160px] truncate font-semibold cursor-pointer ${skin.textPrimaryClass}`}
                        >
                          {item.title}
                        </button>
                        <button
                          type="button"
                          onClick={() => removeFromYouTubeQueue(item.id)}
                          className="text-zinc-500 hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              <p className={`text-[10px] ${skin.textMutedClass}`}>
                Chế độ <strong>youtube-nocookie</strong> sạch gọn (tự động không quảng cáo khi đăng nhập YouTube Premium trên trình duyệt). Dùng nút <strong>Bắt âm thanh PC/Tab</strong> nếu muốn trộn nhạc YouTube vào bản thu âm.
              </p>
            </div>
          </div>
        ) : (
          <>
            <video
              ref={mediaRef}
              src={fileUrl ?? undefined}
              playsInline
              onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
              onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
              onEnded={() => setPlaying(false)}
              className={
                trackMode === 'file' && isVideoFile
                  ? 'mb-4 aspect-video w-full max-h-[300px] rounded-2xl bg-black object-contain'
                  : 'hidden'
              }
            />

            {lrcLines.length > 0 ? (
              <div className="w-full max-w-2xl space-y-2.5 px-2 py-2 text-center">
                <p className="font-medium opacity-45 transition-all duration-300 min-h-[1.25rem] text-sm sm:text-base">
                  {activeLrcIndex > 0 ? lrcLines[activeLrcIndex - 1]?.text : ''}
                </p>
                <p
                  className={`font-extrabold leading-snug tracking-tight transition-all duration-300 min-h-[2rem] text-xl sm:text-2xl ${skin.accentTextClass}`}
                >
                  {activeLrcIndex >= 0 ? lrcLines[activeLrcIndex]?.text : lrcLines[0]?.text}
                </p>
                <p className="font-medium opacity-60 transition-all duration-300 min-h-[1.25rem] text-sm sm:text-base">
                  {lrcLines[activeLrcIndex + 1]?.text ?? ''}
                </p>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-4 text-center">
                <div
                  className={`mb-2.5 flex h-12 w-12 items-center justify-center rounded-2xl border ${skin.subCardClass}`}
                >
                  <Music className={`h-6 w-6 ${skin.accentTextClass}`} />
                </div>
                <h2 className={`font-bold text-base sm:text-lg ${skin.textPrimaryClass}`}>
                  {trackTitle}
                </h2>
                <p className={`mt-1.5 max-w-md text-xs ${skin.textMutedClass}`}>
                  Tone hiện tại: <strong className={skin.accentTextClass}>{workingPreset.name}</strong> •
                  Bấm <strong>Beat Bolero</strong>, <strong>Beat Nhạc Trẻ</strong> hoặc chuyển tab <strong>YouTube Live</strong> để hát ngay!
                </p>
              </div>
            )}

            {/* Live Wave Strip */}
            <div className="mt-3 flex h-8 items-end justify-center gap-1">
              {meterFrame.spectrum.slice(0, 24).map((val, i) => (
                <div
                  key={i}
                  className="w-1.5 rounded-full transition-all duration-75"
                  style={{
                    height: `${Math.max(4, Math.round(val * 30))}px`,
                    backgroundColor: skin.glowColorHex,
                    opacity: 0.75,
                  }}
                />
              ))}
            </div>
          </>
        )}
      </div>

      {/* Bottom Clean Transport Bar */}
      {sourceTab === 'local' && (
        <div className={`relative z-10 rounded-2xl border p-4 space-y-3 ${skin.subCardClass}`}>
          <div className="flex items-center gap-3">
            <span className={`w-9 font-mono text-[11px] ${skin.textMutedClass}`}>
              {formatTime(currentTime)}
            </span>
            <input
              type="range"
              min={0}
              max={Math.max(1, duration)}
              step={0.1}
              value={currentTime}
              onChange={(e) => handleSeek(Number(e.target.value))}
              className="studio-slider studio-slider-white w-full"
            />
            <span className={`w-9 text-right font-mono text-[11px] ${skin.textMutedClass}`}>
              {formatTime(duration)}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                disabled={trackMode === 'none'}
                onClick={() => void handleTogglePlay()}
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:scale-105 active:scale-95 disabled:opacity-30 transition cursor-pointer ${skin.accentBgClass}`}
              >
                {playing ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5 ml-0.5" />}
              </button>
              <div className="min-w-0">
                <div className={`truncate text-xs font-bold max-w-[180px] sm:max-w-[240px] ${skin.textPrimaryClass}`}>
                  {trackTitle}
                </div>
                <div className={`text-[11px] ${skin.textMutedClass}`}>
                  Tempo {tempo.toFixed(2)}x {deviceProfile.bluetoothMode.enabled ? `• BT ${deviceProfile.bluetoothMode.syncOffsetMs}ms` : ''}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className={`flex items-center gap-1 rounded-full border px-1.5 py-1 ${skin.panelClass}`}>
                <button
                  type="button"
                  onClick={() => updatePitch(-1)}
                  className={`rounded-full p-1 cursor-pointer ${skin.textPrimaryClass}`}
                  title="Giảm tông nhạc"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className={`min-w-[56px] text-center font-mono text-xs font-bold ${skin.accentTextClass}`}>
                  {pitch === 0 ? 'Tông Gốc' : `${pitch > 0 ? '+' : ''}${pitch} Tone`}
                </span>
                <button
                  type="button"
                  onClick={() => updatePitch(1)}
                  className={`rounded-full p-1 cursor-pointer ${skin.textPrimaryClass}`}
                  title="Tăng tông nhạc"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  const next = !vocalCut;
                  setVocalCut(next);
                  audioEngine.setVocalCut(next);
                }}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  vocalCut ? `${skin.accentBorderClass} ${skin.accentTextClass}` : `${skin.panelClass} ${skin.textMutedClass}`
                }`}
              >
                {vocalCut ? 'Đã Tách Lời' : 'Tách Lời'}
              </button>

              <div className="hidden sm:flex items-center gap-2 pl-1">
                <Volume2 className={`h-4 w-4 ${skin.textMutedClass}`} />
                <input
                  type="range"
                  min={0}
                  max={1.3}
                  step={0.05}
                  value={musicVolume}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setMusicVolume(v);
                    audioEngine.setMusicVolume(v);
                  }}
                  className="studio-slider studio-slider-white w-20"
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  const next = tempo >= 1.15 ? 0.9 : Number((tempo + 0.05).toFixed(2));
                  setTempo(next);
                  audioEngine.setTempo(next);
                }}
                className={`hidden md:inline-flex rounded-full border px-2.5 py-1.5 font-mono text-[11px] cursor-pointer ${skin.panelClass} ${skin.textMutedClass}`}
              >
                {tempo.toFixed(2)}x
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
