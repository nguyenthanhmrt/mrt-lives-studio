import React from 'react';
import { Check, Cpu, DollarSign, Layers, Smartphone, Store, X } from 'lucide-react';

interface CommercialModalProps {
  open: boolean;
  onClose: () => void;
}

export const CommercialModal: React.FC<CommercialModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="relative max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-3xl border border-white/10 bg-zinc-900 p-6 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-xl bg-slate-800 p-2 text-slate-300 hover:bg-slate-700 hover:text-white cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="mb-6">
          <span className="rounded-full bg-amber-500/20 px-3 py-1 text-xs font-bold text-amber-300 border border-amber-500/40">
            ĐỀ XUẤT PHÁT TRIỂN BẢN THƯƠNG MẠI • PC & ANDROID
          </span>
          <h2 className="mt-2.5 text-2xl font-extrabold text-white">
            MRT LIVES STUDIO — Lộ Trình Thương Mại Hóa
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Định vị: "Vang Số Phần Mềm Chuẩn Việt cho Gia Đình" — thay thế vang số rời 2–4 triệu VNĐ bằng ứng dụng PC + Android kết hợp loa Bluetooth & micro có sẵn.
          </p>
        </div>

        {/* 4 Revenue Streams */}
        <div className="mb-6 grid grid-cols-1 gap-3 md:grid-cols-2">
          <div className="rounded-2xl border border-amber-500/30 bg-slate-900/80 p-4">
            <div className="flex items-center gap-2 text-amber-300 font-bold text-sm">
              <DollarSign className="h-4 w-4" />
              1. Freemium & Gói Pro Gia Đình (B2C)
            </div>
            <ul className="mt-2 space-y-1.5 text-xs text-slate-300">
              <li className="flex items-start gap-1.5">
                <Check className="h-3.5 w-3.5 mt-0.5 text-emerald-400 shrink-0" />
                <span><strong>Miễn phí:</strong> 4 preset cơ bản, 1 mô hình âm ly, thu âm tối đa 3 phút.</span>
              </li>
              <li className="flex items-start gap-1.5">
                <Check className="h-3.5 w-3.5 mt-0.5 text-emerald-400 shrink-0" />
                <span><strong>Gói Pro:</strong> 49.000đ/tháng • 399.000đ/năm • 799.000đ trọn đời (1 PC + 1 Android) — mở lõi DSP &lt;12ms, full Âm ly/Vang số, AI Tách lời, xuất WAV.</span>
              </li>
            </ul>
          </div>

          <div className="rounded-2xl border border-cyan-500/30 bg-slate-900/80 p-4">
            <div className="flex items-center gap-2 text-cyan-300 font-bold text-sm">
              <Store className="h-4 w-4" />
              2. Chợ Preset Tone (.ktone.json • Chia 70/30)
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              Kỹ thuật viên âm thanh & ca sĩ cover bán bộ preset chuẩn giọng (VD: <em>Tone Bolero Lệ Quyên</em>, <em>Tone Livestream Icon Upod/XOX K10</em>) giá 29k–99k/gói. Chuẩn file <code className="text-cyan-200">.ktone.json</code> tách rời cấu hình loa Bluetooth giúp người mua nạp vào là hát ngay.
            </p>
          </div>

          <div className="rounded-2xl border border-emerald-500/30 bg-slate-900/80 p-4">
            <div className="flex items-center gap-2 text-emerald-300 font-bold text-sm">
              <Layers className="h-4 w-4" />
              3. Combo Phần Cứng (B2B2C Hardware Bundle)
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              Hợp tác các shop bán micro USB, soundcard và loa kéo Bluetooth: tặng thẻ bản quyền Pro 6–12 tháng kèm sản phẩm, chiết khấu đại lý 35–45%.
            </p>
          </div>

          <div className="rounded-2xl border border-purple-500/30 bg-slate-900/80 p-4">
            <div className="flex items-center gap-2 text-purple-300 font-bold text-sm">
              <Cpu className="h-4 w-4" />
              4. Gói Kỹ Thuật Viên & Phòng Hát (Pro Studio)
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              Thay thế dịch vụ cài Cubase crack qua UltraViewer bằng công cụ lưu hồ sơ tone khách hàng trên Cloud, cài 1 chạm cho nhiều máy.
            </p>
          </div>
        </div>

        {/* 3-Phase Tech Roadmap */}
        <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-white">
            <Smartphone className="h-4 w-4 text-sky-400" />
            Lộ Trình Kỹ Thuật Song Song Windows PC & Android
          </h3>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3 text-xs">
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3">
              <div className="font-bold text-emerald-300">GĐ 1 (Hiện tại — MVP)</div>
              <p className="mt-1 text-slate-300">
                React + TypeScript + Web Audio tách lõi <code className="text-emerald-200">IAudioEngine</code>. Chạy ngay trên PC & trình duyệt Android để test vang, mô phỏng âm ly Bluetooth và demo gọi vốn/bán hàng.
              </p>
            </div>
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3">
              <div className="font-bold text-amber-300">GĐ 2 (v1.0 • 2–3 tháng)</div>
              <p className="mt-1 text-slate-300">
                Đóng gói <strong>Tauri v2</strong> ra Windows <code className="text-amber-200">.exe</code> & Android <code className="text-amber-200">.apk</code> từ chung 1 UI. Thay lõi DSP bằng <strong>Rust native</strong> (WASAPI/ASIO + Android Oboe) kéo độ trễ xuống &lt;12ms, tích hợp VietQR / Google Play Billing.
              </p>
            </div>
            <div className="rounded-xl border border-sky-500/40 bg-sky-500/10 p-3">
              <div className="font-bold text-sky-300">GĐ 3 (v2.0 • 4–6 tháng)</div>
              <p className="mt-1 text-slate-300">
                Tích hợp <strong>AI Tách lời (Demucs/ONNX)</strong> biến mọi bài MP3 thành beat sạch, <strong>Auto-Tune nhẹ</strong> cho giọng live, Chống hú tự động đa băng và khai trương Chợ Tone.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
