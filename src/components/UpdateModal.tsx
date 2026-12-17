import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  CloudDownload,
  ExternalLink,
  GitBranch,
  Loader2,
  RefreshCw,
  Smartphone,
  X,
} from 'lucide-react';
import {
  APP_VERSION,
  checkGithubUpdate,
  getSavedGithubRepo,
  type UpdateCheckResult,
} from '../utils/updater';

interface AndroidUpdaterBridge {
  isAvailable: () => boolean;
  downloadAndInstall: (apkUrl: string) => void;
}

declare global {
  interface Window {
    MrtAndroidUpdater?: AndroidUpdaterBridge;
    __onAndroidUpdateProgress?: (percent: number, state: string, message: string) => void;
  }
}

interface UpdateModalProps {
  open: boolean;
  initialResult?: UpdateCheckResult | null;
  onUpdateFound: (result: UpdateCheckResult) => void;
  onClose: () => void;
}

export const UpdateModal: React.FC<UpdateModalProps> = ({
  open,
  initialResult,
  onUpdateFound,
  onClose,
}) => {
  const [repo, setRepo] = useState<string>(() => getSavedGithubRepo());
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<UpdateCheckResult | null>(initialResult ?? null);
  const [error, setError] = useState<string | null>(null);

  // Native Android download & install progress
  const [androidProgress, setAndroidProgress] = useState<{
    percent: number;
    state: string;
    message: string;
  } | null>(null);

  const hasAndroidNativeUpdater = Boolean(
    typeof window !== 'undefined' && window.MrtAndroidUpdater?.isAvailable?.()
  );

  useEffect(() => {
    if (initialResult) setResult(initialResult);
  }, [initialResult]);

  useEffect(() => {
    window.__onAndroidUpdateProgress = (percent, state, message) => {
      setAndroidProgress({ percent, state, message });
    };
    return () => {
      delete window.__onAndroidUpdateProgress;
    };
  }, []);

  // Auto-check once when opened if no result yet
  useEffect(() => {
    if (open && !result && !checking) {
      void handleCheck();
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleCheck = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setChecking(true);
    setError(null);
    setAndroidProgress(null);
    try {
      const res = await checkGithubUpdate(repo);
      setResult(res);
      onUpdateFound(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Không thể kiểm tra cập nhật từ GitHub.');
      setResult(null);
    } finally {
      setChecking(false);
    }
  };

  const handleAndroidAutoInstall = (apkUrl: string) => {
    setError(null);
    setAndroidProgress({ percent: 1, state: 'downloading', message: 'Đang khởi chạy tải APK...' });
    window.MrtAndroidUpdater?.downloadAndInstall(apkUrl);
  };

  if (!open) return null;

  const isDownloadingAndroid =
    androidProgress?.state === 'downloading' || androidProgress?.state === 'installing';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-md">
      <div className="relative max-h-[88dvh] w-full max-w-xl overflow-y-auto rounded-3xl border border-white/10 bg-zinc-900 p-5 shadow-2xl space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-400">
              <CloudDownload className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-white">
                Cập Nhật Tự Động Từ GitHub
              </h2>
              <p className="text-xs text-zinc-400">
                Hiện tại: <strong className="text-amber-300">v{APP_VERSION}</strong>
                {hasAndroidNativeUpdater ? ' • Tự tải & cài đặt trực tiếp trên Android' : ' • Windows & Android'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-zinc-800 p-2 text-zinc-400 hover:bg-zinc-700 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* GitHub Repo Input */}
        <form onSubmit={(e) => void handleCheck(e)} className="space-y-2">
          <label className="flex items-center gap-1.5 text-xs font-semibold text-zinc-300">
            <GitBranch className="h-3.5 w-3.5 text-amber-400" />
            Kho GitHub phát hành (owner/repo)
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={repo}
              onChange={(e) => setRepo(e.target.value)}
              placeholder="nguyenthanhmrt/mrt-lives-studio"
              className="w-full rounded-xl border border-white/10 bg-zinc-950 px-3 py-2 font-mono text-xs text-white outline-none focus:border-emerald-400"
            />
            <button
              type="submit"
              disabled={checking}
              className="flex shrink-0 items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-extrabold text-zinc-950 hover:bg-emerald-400 disabled:opacity-60 cursor-pointer"
            >
              {checking ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              Kiểm tra
            </button>
          </div>
        </form>

        {error && (
          <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300">
            {error}
          </div>
        )}

        {/* Native Android Live Download Progress Bar */}
        {androidProgress && (
          <div
            className={`rounded-2xl border p-3.5 space-y-2 text-xs ${
              androidProgress.state === 'error'
                ? 'border-rose-500/40 bg-rose-500/10 text-rose-300'
                : androidProgress.state === 'permission'
                  ? 'border-amber-500/40 bg-amber-500/10 text-amber-200'
                  : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
            }`}
          >
            <div className="flex items-center justify-between font-bold">
              <span>{androidProgress.message}</span>
              {androidProgress.percent > 0 && (
                <span className="font-mono">{androidProgress.percent}%</span>
              )}
            </div>
            {androidProgress.percent > 0 && (
              <div className="h-2 w-full overflow-hidden rounded-full bg-black/40">
                <div
                  className="h-full rounded-full bg-emerald-400 transition-all duration-150"
                  style={{ width: `${androidProgress.percent}%` }}
                />
              </div>
            )}
          </div>
        )}

        {/* Update Result */}
        {result && (
          <div
            className={`rounded-2xl border p-4 space-y-3 ${
              result.hasUpdate
                ? 'border-emerald-500/50 bg-emerald-500/10'
                : 'border-white/10 bg-zinc-950/80'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CheckCircle2
                  className={`h-5 w-5 ${result.hasUpdate ? 'text-emerald-400' : 'text-cyan-400'}`}
                />
                <div>
                  <div className="text-sm font-bold text-white">
                    {result.hasUpdate
                      ? `Đã có phiên bản mới: v${result.latestVersion}!`
                      : `Bạn đang dùng bản mới nhất (v${result.latestVersion})`}
                  </div>
                  {result.publishedAt && (
                    <div className="text-[11px] text-zinc-400">
                      Phát hành: {new Date(result.publishedAt).toLocaleString('vi-VN')}
                    </div>
                  )}
                </div>
              </div>
              <a
                href={result.releaseUrl}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1 rounded-xl bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-zinc-200 hover:bg-white/20"
              >
                GitHub <ExternalLink className="h-3 w-3" />
              </a>
            </div>

            {result.recommendedAsset && (
              hasAndroidNativeUpdater &&
              result.recommendedAsset.name.toLowerCase().endsWith('.apk') ? (
                <button
                  type="button"
                  disabled={isDownloadingAndroid}
                  onClick={() => handleAndroidAutoInstall(result.recommendedAsset!.downloadUrl)}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 py-3 text-xs font-extrabold text-zinc-950 hover:bg-emerald-400 disabled:opacity-60 cursor-pointer"
                >
                  {isDownloadingAndroid ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Smartphone className="h-4 w-4" />
                  )}
                  {isDownloadingAndroid
                    ? 'Đang tải & chuẩn bị cài đặt...'
                    : `Tải & Tự Cài Đặt Ngay (${result.recommendedAsset.name})`}
                </button>
              ) : (
                <a
                  href={result.recommendedAsset.downloadUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 py-2.5 text-xs font-extrabold text-zinc-950 hover:bg-emerald-400"
                >
                  <CloudDownload className="h-4 w-4" />
                  Tải bản cập nhật ({result.recommendedAsset.name})
                </a>
              )
            )}

            {result.allAssets.length > 0 && (
              <div className="space-y-1 pt-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                  Tất cả tệp cài đặt:
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {result.allAssets.map((a) => (
                    <a
                      key={a.name}
                      href={a.downloadUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-lg border border-white/10 bg-zinc-900 px-2.5 py-1 font-mono text-[10px] text-cyan-300 hover:border-cyan-400"
                    >
                      {a.name} ({(a.sizeBytes / 1048576).toFixed(1)} MB)
                    </a>
                  ))}
                </div>
              </div>
            )}

            <div className="max-h-32 overflow-y-auto rounded-xl bg-black/40 p-2.5 text-[11px] whitespace-pre-wrap text-zinc-300">
              {result.notes}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
