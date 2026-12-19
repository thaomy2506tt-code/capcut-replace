# Thay nhân vật video bằng ảnh của bạn (GitHub Pages)

Trình soạn thảo tương như CapCut chạy trên trình duyệt (GitHub Pages). Người dùng tải video gốc và ảnh của mình, vẽ vùng nhân vật, rồi xuất video với nhân vật được thay bằng ảnh của người dùng — **giữ nguyên khuôn mặt ảnh của bạn** (ảnh được dùng nguyên vẹn, không thay đổi gì) và giữ nguyên audio, các frame ngoài vùng nhân vật.

## Cách dùng (trên GitHub Pages)

1. Mở trang GitHub Pages của repo (URL dạng `https://<user>.github.io/<repo>/`).
2. Tải video gốc (mp4). Video mặc định có sẵn trong repo: `source-video.mp4`.
3. Tải ảnh của bạn (có thể nhiều ảnh, mỗi ảnh sẽ được vẽ lên cùng vùng theo thứ tự).
4. Vẽ vùng nhân vật: bấm từng điểm trên preview video (cần ít nhất 3 điểm). Ảnh chỉ được áp dụng trong vùng đó.
5. Đánh dấu: "Giữ nguyên khuôn mặt của ảnh mới" (mặc định bật).
6. Chọn định dạng đầu ra (MP4 hoặc WebM) rồi bấm **Xuất video**.

## Yêu cầu môi trường

- Trình duyệt Chromium/Edge (MediaRecorder, WebCodecs).
- Video source phải có audio (mp4).

## Cấu trúc

- `index.html`, `css/style.css`, `js/app.js` — giao diện + logic thay ảnh.
- `source-video.mp4` — video mẫu.
- `.github/workflows/deploy.yml` — deploy GitHub Pages.

## Deploy

Repo đã được tạo kèm GitHub Pages. Nếu tạo lại repo:

```bash
gh repo create capcut-replace --public --source . --remote origin --pages
gh auth setup-git
git push -u origin main
```
