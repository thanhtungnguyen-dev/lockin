# Microsoft Store Listing Kit — LockIn

## 1. App Identity (Partner Center Checklist)
- **Display Name**: `LockIn` (or `LockIn — Focus, Plan & Study`)
- **Identity Name**: `ThanhTungNguyen.LockIn` (matches `package.json -> build.appx.identityName`)
- **Publisher**: Replace `"CN=PLACEHOLDER_FROM_PARTNER_CENTER"` in `package.json` with your exact Partner Center `CN=...` before running `npm run app:store`.
- **Category**: `Productivity` (Secondary: `Education`)
- **Languages**: `vi-VN`, `en-US`
- **Pricing**: Free
- **Age Rating**: 3+ / Everyone (no user-generated public feeds, no ads, no IAP, no chat)
- **Privacy Policy URL**: `https://github.com/thanhtungnguyen-dev/lockin/blob/main/docs/PRIVACY.md`
- **Support / Website URL**: `https://github.com/thanhtungnguyen-dev/lockin`

---

## 2. Store Description — English (`en-US`)

### Short Description (tagline)
Offline-first study & deep focus workspace with 3D Mochi, Dynamic Island, Kanban plans, spaced repetition, and on-device AI Focus Guard.

### Full Description
**LockIn** is a calm, zero-account, 100% offline-first focus and study workspace designed for students, developers, and deep-work sessions on Windows 11.

**Key Highlights**
- **Focus-First Pomodoro & Pure Zen (`Z`)**: Launch straight into your Focus Room with 1-click presets (25/5, 50/10, 90/15, or custom), Auto-Chain cycles, session crash recovery, and Windows Taskbar progress + Thumbnail controls.
- **Floating Dynamic Island**: A 60fps spring-animated floating HUD with 3 layouts, 4 instant presets, Quick Note (`Ctrl+Alt+N`), Quiet Mode, and synced music lyrics.
- **Interactive 3D Mochi Companion**: Sculpted 3D Clay Mochi with tactile reactions, 9 unlockable 3D accessories, a 360° WebGL PBR Mochi Studio, Mystery Chests, and 15 progression ranks (0h → 10,000h).
- **12 Studio-Mastered Ambient Soundscapes**: Anti-fatigue EBU R128 (-18.5 LUFS) seamless loops (Rain, Heavy Rain, Thunder, Forest, Wind, Ocean, Hearth, Cafe, Library, Fan, Brown & Pink Noise) plus YouTube/Spotify embed & lyrics sync.
- **WebGL Atmospheric Study Scenes**: Battery-smart `rainy_glass`, `fluid_aurora`, and `warm_hearth` shaders that automatically throttle on battery and pause in Exam Mode.
- **Kanban Plan & Spaced Repetition Memory**: Organize tasks with checklists, review flashcards on a proven 1 → 3 → 7 → 14 → 30-day forgetting curve, and jump anywhere with `Ctrl+K` natural commands (`focus 45 calculus`).
- **100% Local Privacy & Optional AI Focus Guard**: No login, no cloud tracking. Optional camera Focus Guard & Distraction Shield run strictly on-device.

### Search Keywords (max 7)
`focus timer`, `pomodoro`, `study planner`, `spaced repetition`, `ambient sounds`, `productivity`, `deep work`

---

## 3. Mô tả gian hàng — Tiếng Việt (`vi-VN`)

### Mô tả ngắn
Không gian học tập & tập trung 100% offline với Mochi 3D, Dynamic Island, bảng Kế hoạch Kanban, ôn tập ngắt quãng và AI Focus Guard tại chỗ.

### Mô tả chi tiết
**LockIn** là ứng dụng tập trung và học tập chuẩn Windows 11 — **không cần tài khoản, không quảng cáo, 100% riêng tư trên máy**.

**Điểm nổi bật**
- **Focus-First & Pure Zen (`Z`)**: Mở app là vào ngay phòng tập trung với preset 25/5, 50/10, 90/15, tự động nối phiên (Auto-Chain), tự khôi phục phiên nếu tắt máy đột ngột, và thanh tiến độ + nút điều khiển ngay trên Taskbar Windows.
- **Dynamic Island nổi 60fps**: Thanh trạng thái đàn hồi mượt mà với 3 bố cục, 4 preset 1-click, ghi chú nhanh (`Ctrl+Alt+N`), chế độ Yên tĩnh và đồng bộ lời nhạc.
- **Bạn đồng hành Mochi 3D tương tác**: Mochi đất sét 3D phản hồi khi chạm, 9 phụ kiện 3D, phòng trưng bày 3D PBR xoay 360°, Rương Mochi 3D và 15 bậc hạng (0h → 10,000h).
- **12 âm thanh Studio chống mỏi tai**: Phối trộn mượt mà (-18.5 LUFS, nối vòng 3 giây không khựng) gồm Mưa, Sấm, Rừng, Gió, Sóng biển, Lửa trại, Quán cà phê, Thư viện, Quạt, Brown/Pink Noise.
- **Cảnh học WebGL Shader 60fps**: Hiệu ứng kính mưa, cực quang và nắng ấm tự tiết kiệm pin khi rút sạc laptop.
- **Kế hoạch Kanban & Ghi nhớ ngắt quãng**: Ôn thẻ theo đường cong quên lãng, lệnh nhanh `Ctrl+K` (*"focus 45 ôn giải tích"*), đếm ngược kỳ thi và Exam Mode.
- **Riêng tư tuyệt đối**: Camera AI Focus Guard và Chặn xao nhãng xử lý hoàn toàn cục bộ trên máy bạn.

---

## 4. Store Screenshots (`docs/store-screenshots/`, `1920×1080`)
1. `01-focus-room-dark.png` — Focus Room Dark with WebGL `rainy_glass` & 3D Clay Mochi
2. `02-pure-zen-cinema.png` — Pure Zen Cinema Focus stage
3. `03-mochi-3d-studio.png` — 360° 3D Mochi Studio & Mystery Chest
4. `04-plan-command-palette.png` — Kanban Plan Board & `Ctrl+K` Natural Command Palette
5. `05-dynamic-island-settings.png` — Dynamic Island Studio & 4 Instant Presets

---

## 5. Pre-Submission Build & WACK Checklist
1. Set your real Partner Center `publisher` CN in `package.json` (`build.appx.publisher`).
2. Run `npm test` (all 40 suites) & `npm run build`.
3. Build MSIX: `npm run app:store`.
4. Run **Windows App Certification Kit (WACK)** against `release/*.appx` / `.msix` before uploading to Partner Center.
