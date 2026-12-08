# Privacy Policy — LockIn (Focus, Plan & Spaced Study)

*Last updated: December 8, 2026*

## English Summary

LockIn is an **offline-first** desktop study application built to respect your privacy:

1. **Local Storage Only**: All study cards, plans, focus session logs, custom images, and preferences are stored locally on your device (`AppData` / `localStorage`). LockIn does not require an account and does not operate tracking or analytics servers.
2. **Optional On-Device Camera (Focus Guard / Hand Gestures)**:
   - Disabled unless you explicitly turn it on in Settings.
   - Processed **100% locally on your device** via MediaPipe WASM.
   - Camera frames are **never displayed, saved, recorded, or uploaded** to any server.
3. **Optional Active-Window Guard**: Only inspects the active foreground window title/URL locally on-device during an active Focus session when enabled by you. No browsing history is stored or uploaded.
4. **Optional Network Features**:
   - **YouTube / Spotify Embed & Lyrics**: When you paste a music link, LockIn queries public metadata/lyric endpoints (YouTube, LRCLIB, NetEase, KuGou) strictly for that track.
   - **Cloud Folder Sync**: When configured by you, LockIn writes/reads `lockin-sync.json` inside a local folder of your choice (e.g., OneDrive or Google Drive).
5. **Contact**: [github.com/thanhtungnguyen-dev/lockin](https://github.com/thanhtungnguyen-dev/lockin)

---

## Tiếng Việt — Chính sách quyền riêng tư

LockIn là ứng dụng học tập **ưu tiên ngoại tuyến (offline-first)** tôn trọng tuyệt đối quyền riêng tư của bạn:

1. **Lưu trữ cục bộ trên máy**: Toàn bộ thẻ ghi nhớ, kế hoạch, lịch sử Focus, ảnh nền và cài đặt đều lưu ngay trên máy tính của bạn. Ứng dụng không yêu cầu đăng nhập và không thu thập dữ liệu người dùng.
2. **Camera Focus Guard / Cử chỉ tay (tùy chọn)**:
   - Mặc định tắt, chỉ chạy khi bạn tự bật trong Cài đặt.
   - Xử lý **100% cục bộ trên thiết bị** bằng MediaPipe WASM.
   - Hình ảnh camera **không bao giờ được hiển thị, ghi lại, lưu trữ hay gửi lên mạng**.
3. **Giám sát cửa sổ mất tập trung (tùy chọn)**: Chỉ kiểm tra tiêu đề/URL cửa sổ đang mở ngay trên máy trong lúc chạy Focus để nhắc nhở nhẹ nhàng; không lưu hay gửi lịch sử duyệt web.
4. **Kết nối mạng tùy chọn**: Chỉ gọi API khi bạn dán link nhạc (để phát nhạc & lấy lời bài hát) hoặc tự chọn thư mục đồng bộ OneDrive/Google Drive cá nhân.
