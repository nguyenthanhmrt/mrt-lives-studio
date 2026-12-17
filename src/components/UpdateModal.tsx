import React, { useState } from 'react';
import {
  CheckCircle2,
  CloudDownload,
  ExternalLink,
  GitBranch,
  Loader2,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  APP_VERSION,
  checkGithubUpdate,
  getSavedGithubRepo,
  type UpdateCheckResult,
} from '../utils/updater';

interface UpdateModalProps {
  open: boolean;
  onUpdateFound: (hasUpdate: boolean) => void;
  onClose: () => void;
}

export const UpdateModal: React.FC<UpdateModalProps> = ({ open, onUpdateFound, onClose }) => {
  const [repo, setRepo] = useState<string>(() => getSavedGithubRepo());
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<UpdateCheckResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleCheck = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setChecking(true);
    setError(null);
    try {
      const res = await checkGithubUpdate(repo);
      setResult(res);
      onUpdateFound(res.hasUpdate);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Không thể kiểm tra cập nhật từ GitHub.');
      setResult(null);
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
      <div className="relative max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-white/10 bg-zinc-900 p-6 shadow-2xl space-y-5">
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
                Phiên bản hiện tại: <strong className="text-amber-300">v{APP_VERSION}</strong> • Hỗ trợ Windows & Android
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
              placeholder="vd: ten-github-cua-ban/mrt-lives-studio"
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
              <a
                href={result.recommendedAsset.downloadUrl}
                target="_blank"
                rel="noreferrer"
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 py-2.5 text-xs font-extrabold text-zinc-950 hover:bg-emerald-400"
              >
                <CloudDownload className="h-4 w-4" />
                Tải bản cập nhật cho máy này ({result.recommendedAsset.name})
              </a>
            )}

            {result.allAssets.length > 0 && (
              <div className="space-y-1 pt-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                  Tất cả tệp cài đặt trong bản phát hành:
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

        {/* CI/CD GitHub Auto-Release Instructions */}
        <div className="rounded-2xl border border-white/10 bg-zinc-950/70 p-4 space-y-2 text-xs text-zinc-300">
          <div className="font-bold text-amber-300">
            Quy trình tự động build & cập nhật khi đẩy lên GitHub:
          </div>
          <p className="text-[11px] text-zinc-400">
            Mình đã tạo sẵn workflow <code className="text-cyan-300">.github/workflows/release.yml</code>. Mỗi khi bạn muốn tung bản cập nhật mới cho cả PC Windows và điện thoại Android, chỉ cần chạy:
          </p>
          <pre className="overflow-x-auto rounded-xl bg-black/70 p-2.5 font-mono text-[11px] text-emerald-300">
{`git add .
git commit -m "release: v1.0.1"
git tag v1.0.1
git push origin main --tags`}
          </pre>
          <p className="text-[11px] text-zinc-400">
            GitHub Actions sẽ tự động chạy test, build file <strong>.exe / .msi</strong> + <strong>Android .apk</strong> và đăng lên mục Releases — người dùng bấm <strong>Cập nhật</strong> trong app sẽ thấy ngay!
          </p>
        </div>
      </div>
    </div>
  );
};
