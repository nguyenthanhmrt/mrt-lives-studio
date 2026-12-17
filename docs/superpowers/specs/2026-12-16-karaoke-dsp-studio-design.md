# Thiết kế Ứng dụng Karaoke Tích hợp, Vang Điện Tử & Quản lý Tone Thu Âm (VangViet Studio)

**Ngày:** 2026-12-16  
**Kiến trúc được chọn:** Hướng 3 — Kiến trúc tách lõi `AudioEngine` 2 giai đoạn (Giai đoạn 1: React + TypeScript + Web Audio/AudioWorklet chạy ngay trên PC & trình duyệt Android; Giai đoạn 2: Đóng gói Tauri v2 cho Windows + Android song song, thay lõi DSP bằng Rust native độ trễ thấp).

---

## 1. Mục tiêu & Bài toán thực tế (Intent & Why)

Người dùng hát karaoke tại nhà trên máy tính (Windows) hoặc điện thoại/máy tính bảng Android thường gặp 3 rào cản lớn:
1. **Thiếu tiếng vang chuẩn karaoke**: Hát trực tiếp qua mic USB/soundcard giá rẻ bị khô tiếng; muốn có vang hay phải mua vang số rời (1,5–5 triệu VNĐ) hoặc thuê thợ cài phần mềm phòng thu (Cubase + VST) rất phức tạp.
2. **Phát qua loa Bluetooth bị chói, khô hoặc lệch nhịp**: Nhiều gia đình kết nối PC/điện thoại ra loa kéo hoặc loa Bluetooth (JBL, Marshall, Harman Kardon...) để hát nhưng thiếu chất âm ấm áp của âm ly karaoke truyền thống (như Jarguar 203N) hay sự sạch sáng của vang số (X5/X12), dễ bị rè loa khi mở lớn hoặc hú micro.
3. **Khó quản lý tone hát & thu âm**: Mỗi dòng nhạc (Bolero, Nhạc trẻ, Remix, Acoustic) và mỗi chất giọng (Nam trầm, Nữ cao) cần một cấu hình Echo/Reverb/EQ riêng, đồng thời cần tăng/giảm tông bài hát và ghi âm lại bản hát hoàn chỉnh.

**Mục tiêu sản phẩm:** Xây dựng **VangViet Studio** — ứng dụng Karaoke tích hợp "tất cả trong một" với giao diện tiếng Việt trực quan, cho phép mở nhạc karaoke (chỉnh tông bài hát), bật vang điện tử & mô phỏng âm ly khi phát loa Bluetooth, quản lý/chuyển nhanh các preset tone thu âm và ghi âm xuất file, đồng thời đặt nền móng kiến trúc và lộ trình thương mại hóa cho cả **Windows PC và Android**.

---

## 2. Phạm vi: Goals, Non-Goals & Anti-Goals

### Goals (Giai đoạn 1 — Bản MVP hoàn chỉnh chạy được ngay)
- **Trình phát Karaoke tích hợp**:
  - Nạp file nhạc/video karaoke từ máy (`.mp3`, `.wav`, `.ogg`, `.mp4`, `.webm`) và kèm sẵn **nhạc nền demo tạo bằng bộ tổng hợp tích hợp** để người dùng test ngay không cần tải file ngoài.
  - Tăng/giảm tông bài hát (**Key Shift: -6 đến +6 bán cung**) và chỉnh tốc độ (**Tempo: 0.75x – 1.25x**).
  - Nút **Tách lời cơ bản (Vocal Cut)** theo kỹ thuật Mid-Side cancellation cho file nhạc stereo thông thường.
  - Hỗ trợ nạp lời bài hát `.lrc` đồng bộ thời gian + tab **Nhúng YouTube Karaoke** (hát trực tiếp cùng micro vang điện tử).
- **Bộ Vang Điện Tử Real-time (Digital Vocal DSP)**:
  - Chuỗi xử lý micro trực tiếp: Input Gain -> Noise Gate & Lọc trầm (HPF 80Hz) -> **EQ 3 băng tần (Bass / Mid / Treble)** -> **Chống hú (Anti-Feedback Notch)** -> **Compressor (Nén giọng chống vỡ)** -> Gửi song song sang **Echo (Delay Time, Repeat/Feedback, Hi-Cut)** và **Reverb (Room Size, Decay, Pre-delay, Wet Mix)**.
  - Đồng hồ đo mức âm thanh thực tế (VU Meter Mic / Music / Master) và phổ tần số (Spectrum Visualizer).
- **Mô phỏng Vang & Âm Ly khi phát qua Bluetooth (Bluetooth Amply & Vang Simulator)**:
  - 4 mô hình phần cứng đặc trưng karaoke Việt Nam:
    1. **Jarguar PA-203N (Analog Ấm)**: Mô phỏng mạch tiền khuếch đại analog (soft-clip warmth), Echo dày kiểu mạch BBD, nâng trung trầm ấm giọng.
    2. **Vang Số X5/X12 (Sáng Sạch)**: Reverb thoáng, Echo tách bạch, cắt nhẹ vùng um (250Hz) và nâng độ sáng (Air 8kHz).
    3. **Loa Kéo DSP (Ngoài Trời)**: Tăng lực bass (Loudness contour), nén động mạnh hơn để tiếng bay xa và không vỡ tiếng.
    4. **Studio Direct (Thu Âm Mộc)**: Tín hiệu sạch trung thực, không màu âm ly, phù hợp thu âm cover/podcast.
  - **Chế độ Tối ưu Bluetooth**:
    - Bộ chọn thiết bị đầu ra âm thanh (`Audio Output Device` qua `setSinkId` trên trình duyệt hỗ trợ) để trỏ thẳng ra loa Bluetooth.
    - Thanh **Bù trễ Bluetooth (Sync Offset: 0–350ms)** giúp khớp bản thu âm giọng hát với nhạc nền và đồng bộ lời `.lrc` khi phát qua loa Bluetooth.
    - **Bộ bảo vệ loa Bluetooth (Safety Limiter)** chống rè/vỡ màng loa khi cao trào + **Cảnh báo thông minh** khi người dùng chọn nhầm micro Bluetooth (tránh chế độ HFP mono chất lượng thấp và vòng lặp hú).
- **Quản lý Tone Thu Âm & Preset**:
  - 8 preset cài sẵn theo nhu cầu Việt Nam (Bolero Trữ Tình, Nhạc Trẻ Sáng Giọng, Remix Sôi Động, Giọng Nam Trầm, Giọng Nữ Cao, Hát Loa Bluetooth Ấm, Thu Âm Studio Mộc, MC / Phát Biểu).
  - Đầy đủ chức năng: Tạo mới, Lưu đè, Nhân bản, Đổi tên, Xóa, Gắn thẻ (Tag), Tìm kiếm, Đánh dấu yêu thích.
  - **So sánh nhanh A/B** giữa 2 cấu hình tone đang chỉnh.
  - **Xuất / Nhập file preset (`.ktone.json`)** để chia sẻ hoặc bán gói tone.
  - Lưu bền vững trên trình duyệt (`localStorage` / IndexedDB).
- **Thu Âm & Thư viện Bản Thu**:
  - Ghi âm bản trộn hoàn chỉnh (**Nhạc nền + Giọng đã qua vang/âm ly**) hoặc chỉ ghi giọng.
  - Nghe lại ngay trong app, đổi tên, xóa, và tải xuống file âm thanh (`.wav` / `.webm`).
- **Kiến trúc sẵn sàng cho Giai đoạn 2 (Windows + Android)**:
  - Toàn bộ giao diện & quản lý dữ liệu chỉ nói chuyện với âm thanh qua interface `IAudioEngine` độc lập.
  - Giao diện Responsive tối ưu cho cả màn hình PC ngang (bàn điều khiển) lẫn màn hình dọc/ngang trên Android (PWA / Tauri Mobile).
- **Tài liệu Đề xuất Phát triển Bản Thương Mại**:
  - Đính kèm kế hoạch kinh doanh, định giá, lộ trình kỹ thuật PC + Android (Tauri v2 + Rust DSP), bản quyền và chiến lược tiếp cận thị trường Việt Nam.

### Non-Goals (Không làm trong Giai đoạn 1)
- Không xây dựng máy chủ lưu trữ/phát nhạc bản quyền (tránh rủi ro pháp lý bản quyền âm nhạc; người dùng tự nạp beat hoặc dùng YouTube).
- Không hỗ trợ nạp plugin VST3/AU của bên thứ ba.
- Không làm trình dựng đa track (DAW timeline phức tạp như Cubase/Audition).
- Không build sẵn file `.apk` / `.exe` native ngay trong Giai đoạn 1 (nhưng cấu trúc dự án tương thích 100% để bọc Tauri v2 ở Giai đoạn 2).

### Anti-Goals (Những điều phải tránh)
- **Không làm giao diện rườm rà kiểu kỹ thuật viên phòng thu**: Người hát gia đình phải bật mic, chọn 1 preset (VD: "Bolero Loa Bluetooth") và hát được trong vòng 30 giây.
- **Không gây hú rít bất ngờ**: Khi bật mic lần đầu hoặc chuyển sang chế độ Bluetooth, mặc định bật bộ chống hú/limiter và nhắc người dùng kiểm tra âm lượng monitor.
- **Không gắn chặt logic DSP vào React component**: Mọi xử lý Web Audio phải nằm gọn trong module `audio-engine` triển khai `IAudioEngine`.

---

## 3. Ràng buộc kỹ thuật (Constraints)

1. **Môi trường phát triển hiện có**: Windows, đã cài sẵn `Node.js/npm` và `Rust (cargo/rustc)`, chưa có Flutter.
2. **Giới hạn của trình duyệt với YouTube**: Do chính sách bảo mật CORS của trình duyệt, không thể lấy luồng âm thanh trực tiếp từ `<iframe>` YouTube đưa vào Web Audio API để đổi tông hay thu âm chung vào file mix. Do đó:
   - Chế độ **File Beat cục bộ / Demo tích hợp**: Hỗ trợ đầy đủ đổi tông (Pitch Shift), tách lời (Vocal Cut), mô phỏng âm ly cho cả nhạc + mic, và thu âm trọn gói Beat + Mic.
   - Chế độ **YouTube Karaoke**: Hiển thị trình phát YouTube nhúng ngay trong app để xem lời & hát cùng micro đã xử lý vang + mô phỏng âm ly (có ghi chú rõ cho người dùng trong giao diện).
3. **Giới hạn Bluetooth trên hệ điều hành**:
   - Loa Bluetooth (A2DP) có độ trễ tự nhiên 120–250ms. Khi hát ra loa Bluetooth, không nên bật monitor giọng trực tiếp từ micro nếu loa đặt quá gần micro (dễ hú), hoặc cần giữ khoảng cách và bật Anti-Feedback.
   - Nếu chọn cả Input lẫn Output là cùng một tai nghe/loa Bluetooth, Windows/Android sẽ ép về profile HFP (âm thanh mono 8kHz/16kHz rất tệ). Ứng dụng sẽ phát hiện tên thiết bị trùng nhau giữa Input và Output để hiện cảnh báo khuyên dùng mic rời/mic laptop.
4. **Tính năng chọn Output (`setSinkId`)**: Hoạt động tốt trên Chrome/Edge/Tauri WebView2; với trình duyệt không hỗ trợ (như Safari/Firefox cũ), ẩn nhẹ nút chọn thiết bị đầu ra và hiển thị hướng dẫn chọn loa Bluetooth trong cài đặt hệ điều hành.

---

## 4. Các hướng tiếp cận đã cân nhắc (Approaches)

| Hướng | Mô tả | Đánh đổi | Trạng thái |
|---|---|---|---|
| **Hướng 1: Thuần Web/PWA + Capacitor/Electron** | React + TypeScript + Web Audio API đóng gói đa nền tảng. | Ra mắt nhanh, có bản Web dùng thử, nhưng bị trần độ trễ của Web Audio ở mọi phiên bản. | Loại |
| **Hướng 2: Thuần Tauri v2 + Rust Native DSP ngay từ đầu** | React UI + Rust audio engine (`cpal`/WASAPI/Oboe) từ ngày đầu. | Độ trễ <15ms chuẩn vang số, nhưng dựng MVP lâu, cần Android SDK/NDK ngay, không có bản Web dùng thử. | Loại |
| **Hướng 3: Kiến trúc tách lõi 2 giai đoạn (React + `IAudioEngine`)** | GĐ1 chạy Web Audio/AudioWorklet (test ngay PC + Android Web); GĐ2 bọc Tauri v2 & thay lõi `IAudioEngine` bằng Rust native. | GĐ1 độ trễ ở mức Web Audio (~30–60ms), đổi lại có ngay app hoàn chỉnh để trải nghiệm, demo thương mại và lộ trình nâng cấp không phải viết lại UI/dữ liệu. | **Đã chọn** |

---

## 5. Kiến trúc hệ thống & Chuỗi xử lý âm thanh (Architecture)

### 5.1. Kiến trúc tổng thể (Sẵn sàng cho PC & Android)

*(Quyết định kỹ thuật)* Interface `IAudioEngine` được thiết kế **thuần dữ liệu (IPC-friendly)**, không để lộ bất kỳ đối tượng Web Audio nào (`AudioContext`, `AnalyserNode`, `AudioNode`) ra tầng React UI. Tầng UI chỉ gọi các lệnh bất đồng bộ (`setPreset`, `setPitch`, `startRecording`...) và nhận dữ liệu đồng hồ/phổ tần dạng số thuần (`MeterFrame`) theo nhịp ~30–60fps. Riêng phần phát video karaoke cục bộ (`.mp4`/`.webm`) đi qua một adapter rõ ràng (`attachMediaElement`) để Giai đoạn 2 dễ thay bằng bộ giải mã native của Tauri v2.

```text
+-------------------------------------------------------------------+
|                   UI Layer (React + TypeScript)                   |
|  [Karaoke Player]  [Vang & Amply Console]  [Tone Manager]  [Rec]  |
+---------------------------------+---------------------------------+
                                  |
                         (Zustand / State Store)
                [Tone Presets]  +  [Device / BT Profile]
                                  |
+---------------------------------v---------------------------------+
|                 IAudioEngine (IPC-Clean Contract)                 |
|  startMic() | setPreset() | setDeviceConfig() | getMeterFrame()   |
|  loadTrack() | setPitch() | startRecording(mode) | scanFeedback() |
+----------------+---------------------------------+----------------+
                 |                                 |
      [Giai đoạn 1: Đang xây]           [Giai đoạn 2: Tauri v2 Pro]
                 v                                 v
+--------------------------------+  +-------------------------------+
|   WebAudioEngine (Browser/PWA) |  |  RustNativeAudioEngine (FFI)  |
|   Web Audio API + AudioWorklet |  |  cpal (WASAPI/ASIO) + Oboe    |
|   Impulse Reverb + Pitch Shift |  |  Ultra-low latency (<12ms)    |
+--------------------------------+  +-------------------------------+
```

### 5.2. Chuỗi xử lý DSP (Signal Chain — Tách Bus Vocal / Music / Record)

*(Quyết định kỹ thuật)* Tách riêng **Vocal Bus**, **Music Bus**, **Live Monitor Bus** và **Delay-Compensated Record Bus** để giải quyết 3 bài toán thực tế: (1) tránh méo tiếng nhạc nền khi chạy qua mạch mô phỏng độ ấm âm ly, (2) cho phép thu âm **"Chỉ ghi giọng đã qua vang/âm ly"** trong khi nhạc nền vẫn phát ra loa để hát theo, và (3) bù trễ Bluetooth (`syncOffsetMs`) trực tiếp trên nhánh thu âm mà không làm trễ nhạc đang nghe.

```text
[Micro Input (AEC off mặc định, có nút bật cho mic laptop)]
   │
   ▼
[Input Gain] ──► [HPF 80Hz + Noise Gate] ──► [3-Band Vocal EQ]
                                                     │
                                                     ▼
                                     [Anti-Feedback: 2 Notch Filters]
                                     (Chỉnh tay + nút "Quét & Chặn hú" FFT)
                                                     │
                                                     ▼
                                            [Vocal Compressor]
                                                     │
                         ┌───────────────────────────┼───────────────────────────┐
                         ▼                           ▼                           ▼
                    [Dry Bus]               [Echo Send (BBD/Dig)]       [Reverb Send (IR)]
                         │                   Delay / Repeat / HiCut      Size / Decay / Mix
                         └───────────────────────────┼───────────────────────────┘
                                                     ▼
                                       [Vocal Amply & Warmth Stage]
                                       • Analog Soft-Clip (Jarguar/X5/Loa kéo)
                                       • Amp Vocal Contour & Presence
                                                     │
                          ┌──────────────────────────┴──────────────────────────┐
                          ▼                                                     ▼
               [Mic Monitor Gain + Soft-Ramp]                        [Vocal Record Tap]
               (Bật mặc định, tự giảm âm khi hú)                                │
                          │                                                     │
[Music File / Demo] ──► [Pitch Shift (-6..+6)] ──► [Vocal Cut] ──► [Music Vol]  │
                          │                                             │       │
                          │                          ┌──────────────────┤       │
                          │                          ▼                  ▼       │
                          │                [BT Sync DelayNode]    [Live Master] │
                          │                (0–350ms cho Rec)            │       │
                          │                          │                  ▼       │
                          │                          │       [BT Speaker EQ +   │
                          │                          │        Safety Limiter]   │
                          │                          │                  │       │
                          │                          ▼                  ▼       │
                          │              [Record Mix Bus]◄────── (Mode: Mix/Mic)│
                          │              (MediaRecorder)        [Output Sink]   │
                          │              (WAV / WebM)           (Loa Bluetooth) │
```

*(Quyết định kỹ thuật về Chống hú & Monitor Bluetooth)*:
- **Live Monitor bật mặc định** khi mở micro để người dùng nghe được tiếng vang ngay lập tức, nhưng có **nút Mute/Volume Monitor riêng**, **Soft-Ramp 400ms** khi bật để tránh giật mình, và **bộ tự động hạ âm lượng (Runaway Guard)** nếu phát hiện mức tín hiệu hú kéo dài.
- **Anti-Feedback GĐ1**: Gồm 2 bộ lọc Notch (chỉnh tay + nút **"Quét & Chặn hú"** tự động đọc đỉnh tần số hú từ FFT micro và khóa tần số cắt).
- **Browser AEC**: Mặc định tắt (`echoCancellation: false`) để giữ nguyên chất lượng giọng hát, nhưng có công tắc bật trong mục Thiết bị/Bluetooth cho trường hợp hát bằng mic tích hợp của laptop đặt sát loa.

### 5.3. Tách biệt Dữ liệu: Preset Tone (`.ktone.json`) vs. Hồ sơ Thiết bị (Device Profile)

*(Quyết định kỹ thuật)* Để file preset `.ktone.json` (`schemaVersion: 1`) có thể chia sẻ hoặc mua bán trên Chợ Tone mà **không bao giờ ghi đè** cấu hình độ trễ loa Bluetooth hay tắt bộ bảo vệ loa của người mua, dữ liệu được tách thành 2 lớp độc lập:

1. **Tone Preset (`.ktone.json` — di động, chia sẻ/bán được)**:
   - Metadata: `schemaVersion: 1`, `id`, `name`, `category` (`bolero` | `pop` | `remix` | `studio` | `mc` | `custom`), `voiceType` (`male` | `female` | `universal`), `tags[]`, `favorite`, `author`, `createdAt`.
   - Vocal DSP: `micGain`, `noiseGateThreshold`, `eq { bass, mid, treble }`, `compressor { threshold, ratio }`.
   - Vang (Effects): `echo { enabled, mix, delayMs, feedback, hiCutHz }`, `reverb { enabled, mix, decaySec, preDelayMs, brightness }`.
   - Chất âm Âm ly: `ampModel` (`jarguar203n` | `vangsoX5` | `loakeoDsp` | `studioDirect`), `ampWarmth`, `bassBoost`.
2. **Hồ sơ Thiết bị & Bluetooth (Lưu cục bộ theo từng máy, không bị ghi đè khi đổi preset)**:
   - `inputDeviceId`, `outputDeviceId`, `micMonitorVolume`, `micMonitorMuted`, `aecEnabled`.
   - `bluetoothMode { enabled, syncOffsetMs, safetyLimiterEnabled, speakerProfile }`.
   - `roomAntiFeedback { enabled, notches: [{ freq, q, gain }] }` (tần số hú phụ thuộc phòng/loa thực tế, không gắn cứng theo bài hát).

### 5.4. Trải nghiệm Giao diện (UI Layout)
- **Phong cách**: Giao diện Dark Pro-Audio kết hợp nét gần gũi của vang số/âm ly karaoke Việt Nam (đèn LED mức tín hiệu xanh-vàng-đỏ, núm xoay / thanh trượt mượt, chữ tiếng Việt rõ ràng).
- **Bố cục trên PC (Desktop)**:
  - **Thanh trên cùng (Top Bar)**: Logo VangViet Studio, nút Bật/Tắt Micro (kèm đèn trạng thái), Bộ chọn thiết bị Input/Output (chọn Loa Bluetooth), nút Thu Âm nhanh, Đồng hồ VU Master.
  - **Cột trái (25%) — Kho Preset Tone**: Tìm kiếm, lọc theo thể loại/giọng, danh sách preset 1-chạm, nút So sánh A/B, Lưu/Xuất/Nhập `.ktone.json`.
  - **Khu vực trung tâm (50%) — Bàn điều khiển Vang & Mô phỏng Âm ly**:
    - Tab **Vang Điện Tử**: Các cụm điều khiển Mic EQ, Echo, Reverb, Chống hú/Nén giọng kèm phổ tần số trực quan.
    - Tab **Âm Ly & Bluetooth**: Chọn 4 mô hình âm ly (Jarguar 203N, Vang số X5, Loa kéo DSP, Studio), thanh độ ấm (Warmth), Bass Boost, bật chế độ Bluetooth + thanh bù trễ (ms) + kiểm tra hú/HFP.
  - **Cột phải (25%) — Karaoke & Thu Âm**:
    - Trình phát nhạc/video karaoke (chọn file từ máy, phát nhạc demo tích hợp, hoặc chuyển sang tab YouTube), nút Tăng/Giảm tông bài hát (`-6` đến `+6`), Tách lời, hiển thị lời `.lrc`.
    - Danh sách bản thu âm đã ghi (nghe lại, tải về).
- **Bố cục trên Android / Màn hình nhỏ**: Chuyển thành thanh điều hướng 4 tab dưới đáy (`Hát Karaoke` | `Vang & Mic` | `Âm ly BT` | `Tone & Thu âm`) để thao tác dễ bằng ngón tay.

---

## 6. Đề xuất Phát triển Bản Thương Mại (PC + Android)

### 6.1. Định vị thị trường
**"Vang Số Phần Mềm Chuẩn Việt cho Gia Đình & Người Thích Hát"** — thay thế vang số phần cứng giá 2–4 triệu VNĐ bằng ứng dụng cài trên PC/Android giá mềm, kết hợp dễ dàng với bất kỳ loa Bluetooth hay mic rời nào có sẵn trong nhà.

### 6.2. Mô hình doanh thu (Monetization — 4 nguồn chính)
1. **Freemium + Gói Pro (B2C)**:
   - *Bản Miễn phí*: Hát với 4 preset cơ bản, Echo/Reverb tiêu chuẩn, mô phỏng 1 âm ly, thu âm tối đa 3 phút (có watermark nhẹ ở cuối hoặc giới hạn chất lượng MP3).
   - *Gói Pro Gia Đình*: ~**49.000đ/tháng** hoặc **399.000đ/năm** (hoặc **799.000đ trọn đời** cho 1 PC + 1 Android) — mở khóa lõi DSP độ trễ siêu thấp, đầy đủ mô hình Âm ly/Vang số (Jarguar, X5, X12, Loa kéo), không giới hạn preset & thu âm WAV chất lượng cao, tách lời AI (Vocal Separation).
2. **Chợ Preset Tone (Tone Marketplace — Chia sẻ doanh thu 70/30)**:
   - Hợp tác với các kỹ thuật viên âm thanh, ca sĩ cover, streamer để bán các gói preset "chuẩn giọng" (VD: *Bộ Tone Bolero Lệ Quyên/Quang Lê*, *Bộ Tone Livestream XOX K10/Icon Upod*, giá 29.000đ – 99.000đ/gói).
3. **Bán kèm phần cứng (B2B2C Hardware Bundle)**:
   - Hợp tác với các shop bán micro USB, soundcard livestream và loa kéo Bluetooth tại Việt Nam: tặng thẻ kích hoạt bản quyền 6–12 tháng khi khách mua mic/loa (chia sẻ chiết khấu cho đại lý).
4. **Bản Kỹ Thuật Viên / Phòng Hát (Pro Studio License)**:
   - Gói cho thợ cài âm thanh từ xa: quản lý hồ sơ tone của nhiều khách hàng trên đám mây, cài đặt 1 chạm thay vì mất 1 giờ cài Cubase crack.

### 6.3. Lộ trình kỹ thuật lên Bản Thương Mại (3 Giai đoạn)
- **Giai đoạn 1 (Hiện tại — MVP 2–4 tuần)**: Hoàn thiện ứng dụng Web/PWA tách lõi `IAudioEngine` (React + TypeScript + Web Audio/AudioWorklet), xác thực trải nghiệm người dùng trên PC & trình duyệt Android, thu thập phản hồi về chất âm mô phỏng âm ly và vang.
- **Giai đoạn 2 (Thương mại hóa v1.0 — 2–3 tháng)**:
  - Đóng gói ứng dụng bằng **Tauri v2** ra bản cài đặt Windows (`.msi`/`.exe`) và Android (`.apk`/Google Play) từ chung 1 giao diện React.
  - Viết lõi `RustNativeAudioEngine` dùng `cpal` (WASAPI Exclusive / ASIO trên Windows) và `Oboe` (Android) để kéo độ trễ xuống **<12ms**.
  - Thêm hệ thống tài khoản, đồng bộ Preset lên Cloud (Supabase/Firebase) và thanh toán nội địa (VietQR / MoMo / Google Play Billing).
- **Giai đoạn 3 (Mở rộng v2.0 — 4–6 tháng)**:
  - Tích hợp **AI Tách lời chất lượng cao** (Demucs/ONNX chạy local hoặc cloud) giúp biến bất kỳ bài MP3 nào thành beat karaoke sạch.
  - Tích hợp **Auto-Tune / Pitch Correction** nhẹ cho giọng hát live và **Chống hú tự động thông minh (Dynamic Feedback Destroyer)** khi hát loa Bluetooth ở không gian hẹp.
  - Mở **Chợ Preset Tone** cho cộng đồng kỹ thuật viên âm thanh.

---

## 7. Những quyết định để lại cho quá trình triển khai (Left to Builder)
- Cấu trúc thư mục chi tiết trong `e:\TEmp\karaoke-studio` (Vite + React + TypeScript + Tailwind CSS).
- Cách triển khai cụ thể Impulse Response (tạo thuật toán sinh IR bằng code ngay khi khởi động để không phụ thuộc file âm thanh nặng ngoài mạng) và Pitch Shift trong Web Audio (dùng `AudioWorklet` granular/phase pitch shifter hoặc thư viện DSP nhẹ chạy trong browser).
- Thiết kế chi tiết icon, màu sắc và hiệu ứng chuyển động của bảng điều khiển âm ly/vang số.
