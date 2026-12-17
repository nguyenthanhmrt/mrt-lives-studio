# 🎤 MRT LIVES STUDIO

> **Ứng dụng Karaoke Tích Hợp • Vang Số Điện Tử • Mô Phỏng Âm Ly Bluetooth • Auto-Tune Ca Sĩ • Bàn DJ 2026 & Trống Điện Tử — Đa nền tảng Windows PC & Android (Rust + Tauri v2)**

[![Release](https://img.shields.io/github/v/release/nguyenthanhmrt/mrt-lives-studio?color=f59e0b&label=Phiên%20bản)](https://github.com/nguyenthanhmrt/mrt-lives-studio/releases/latest)
[![Platform](https://img.shields.io/badge/Platform-Windows%20x64%20%7C%20Android%20ARM64-06b6d4)](#tải-về--cài-đặt-nhanh)
[![Stack](https://img.shields.io/badge/Core-Rust%20%2B%20Tauri%20v2%20%2B%20React%2019-10b981)](#kiến-trúc--phát-triển)

---

## ✨ Tính năng nổi bật

- **🎶 Karaoke Tích Hợp & Tìm Kiếm Giọng Nói:**
  - Tìm kiếm Karaoke YouTube trực tiếp trong app (có nút **Tìm bằng giọng nói Tiếng Việt**, gợi ý thể loại Bolero/Nhạc Trẻ/Remix/Song Ca, và **Hàng đợi bài hát**).
  - Hỗ trợ phát file cục bộ (`.mp3`, `.wav`, `.mp4`, `.webm`), **Beat Bolero & Nhạc Trẻ mẫu** tích hợp sẵn, **Tăng/Giảm tông (`-6` đến `+6`)**, **Tempo**, **Tách lời (Vocal Cut)** và lời đồng bộ `.lrc`.
- **🎛️ Vang Số Điện Tử & Mô Phỏng Âm Ly Loa Bluetooth:**
  - Xử lý micro real-time: **Echo**, **Reverb**, **EQ 3 băng tần**, **Compressor**, **Chống hú phòng (Quét FFT & tự khóa 2 điểm hú)**.
  - 4 mô hình phần cứng đặc trưng: **Jarguar PA-203N (Analog Ấm)**, **Vang Số X5/X12 (Sáng Sạch)**, **Loa Kéo DSP (Bass Dày)**, **Studio Direct**.
  - **Bluetooth Mode:** Chọn loa đầu ra (`setSinkId`), **Bù trễ Bluetooth (`0–350ms`)**, bảo vệ chống rè loa (**Safety Limiter**), cảnh báo xung đột **HFP Bluetooth**.
- **🤖 Tự Động Theo Giọng Hát & Auto-Tune Giọng Ca Sĩ:**
  - **Quét Giọng 4s & Live Auto:** Phân tích cao độ (Hz), độ sáng và khoảng cách micro để tự tối ưu EQ/Gain/Vang cho giọng Nam Trầm, Trung Ấm hoặc Nữ Cao.
  - **Auto-Tune Real-time (AudioWorklet):** Tự kéo cao độ đúng nốt theo tông bài (`C` → `B`) và âm giai (**Bolero**, **Thứ**, **Trưởng**, **Tự do**).
- **🎧 Bàn DJ Pro Deck 2026 & Bộ Trống Điện Tử:**
  - 6 Model Flagship 2026: **AlphaTheta XDJ-AZ**, **OPUS-QUAD**, **DDJ-FLX10**, **RANE SYSTEM ONE**, **Denon PRIME 4+**, **Allen & Heath XONE:96**.
  - **6 Núm Xoay DJ tương tác thật** (kéo lên/xuống, cuộn chuột, nháy đúp reset), **2 Fader dọc + Đèn LED VU**, **Mâm Xoay Jog Wheel**, **XY Touch FX Pad** và **Stem Isolate**.
  - **Trống Điện Tử 8 Pad** chơi bằng chuột hoặc bàn phím (`Q W E R` / `A S D F`) kèm **4 Điệu Trống Tự Động** (*Bolero, ChaChaCha, Vinahouse, Pop*) + 8 phím RGB DJ FX (*Còi DJ, Vỗ Tay, Drop Riser, Vinyl Stop*).
- **🎨 11 Skin Hình Dáng & Bố Cục Độc Lập:**
  - Lấy cảm hứng từ các trình phát nhạc & dàn âm thanh huyền thoại: *Pioneer DJ Pro Deck, Modern Stage, Winamp Classic 2.9, Jarguar PA-203N, Vang Số X5 Rack 19", Media Player 9 Chrome, JetAudio Hi-Fi Tower, Boombox Loa Kéo (2 loa nhún theo nhạc), Braun Vinyl Daylight, Cyberpunk Cockpit, AIMP Floating Deck*.
- **📱 Biến Điện Thoại Android Thành Micro Không Dây (Wi-Fi WebRTC):**
  - App Android tích hợp sẵn chế độ **Làm Micro Không Dây** truyền thẳng giọng hát qua Wi-Fi vào Vang Số & Auto-Tune trên PC (không cần trình duyệt, không báo lỗi SSL).
- **🔊 Bộ Trộn Đa Nguồn & Thu Âm:**
  - Trộn đồng thời **Micro 1**, **Line-In / Micro 2 (hát song ca)**, và **Bắt âm thanh PC / Tab YouTube (Loopback)**.
  - Thu âm 2 chế độ (**Nhạc + Giọng** hoặc **Chỉ Ghi Giọng**), nghe lại và tải về máy.
- **☁️ Cập Nhật Tự Động Từ GitHub:**
  - Kiểm tra và tải trực tiếp bản cập nhật mới nhất cho Windows & Android ngay trong app.

---

## 📥 Tải về & Cài đặt nhanh

Tải bản phát hành mới nhất tại trang [**GitHub Releases**](https://github.com/nguyenthanhmrt/mrt-lives-studio/releases/latest):

| Nền tảng | Tệp cài đặt | Ghi chú |
|---|---|---|
| **Windows PC (x64)** | `MRT-LIVES-STUDIO-Windows.exe` | Chạy trực tiếp không cần cài |
| **Windows Installer** | `MRT LIVES STUDIO_1.0.0_x64-setup.exe` / `.msi` | Bộ cài đặt chuẩn Windows |
| **Android & Android TV (ARM64)** | `MRT-LIVES-STUDIO-Android.apk` | Đã ký sẵn, cài trực tiếp trên điện thoại/TV |

---

## 📱 Hướng dẫn dùng App Android làm Micro không dây cho PC

1. Đảm bảo **PC và điện thoại Android dùng chung 1 mạng Wi-Fi**.
2. Trên **PC**: Mở `MRT-LIVES-STUDIO-Windows.exe` → bấm nút **Mic ĐT** (tab **Nhận Mic**) để xem **IP Máy Tính**, **Cổng (`5175`)** và **Mã Phòng**.
3. Trên **Android**: Mở app **MRT LIVES STUDIO** (cấp quyền Micro) → bấm **Mic ĐT** (tự mở tab **Làm Micro**) → nhập IP, Cổng, Mã Phòng → bấm nút **Micro tròn lớn** để hát live trực tiếp qua Vang & Auto-Tune trên PC!

> 💡 **Mẹo chất lượng cao:** Nên dùng **Tai Nghe Kiểm Âm** khi hát Live hoặc Thu Âm để tránh hú rít và cho bản thu sạch nhất.

---

## 🛠️ Kiến trúc & Phát triển

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4, Zustand, Web Audio API + AudioWorklet.
- **Native Core:** Rust + Tauri v2 (Windows x64 & Android ARM64), lõi DSP Rust (`src-tauri/src/dsp.rs`), server signaling Wi-Fi (`src-tauri/src/mic_server.rs`), kiểm tra cập nhật GitHub (`src-tauri/src/updater.rs`).
- **Tài liệu thiết kế & Lộ trình thương mại hóa:** [2026-12-16-karaoke-dsp-studio-design.md](docs/superpowers/specs/2026-12-16-karaoke-dsp-studio-design.md)

### Chạy & Build từ mã nguồn

```powershell
# Cài đặt thư viện
npm install

# Chạy bản Web dev trên PC (http://localhost:5173)
npm run dev

# Chạy toàn bộ unit test (29 JS tests + 3 Rust tests)
npm test
cd src-tauri; cargo test; cd ..

# Build app Windows (.exe / .msi)
npm run tauri:build

# Build app Android (.apk - cần Android SDK & NDK)
npm run android:build
```

---

## 📄 Giấy phép & Lưu ý bản quyền

- Phát triển bởi **MRT LIVES STUDIO**.
- Khi triển khai bản thương mại rộng rãi / phát hành lên Google Play, hãy chuyển bộ tìm kiếm YouTube sang **YouTube Data API v3** chính thức và tuân thủ điều khoản phát video của YouTube.
