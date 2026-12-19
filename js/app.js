'use strict';

/* ============================================================
   Thay nhân vật video bằng ảnh của bạn (GitHub Pages)
   - Tải video gốc (mp4) và 1+ ảnh của bạn.
   - Vẽ vùng nhân vật bằng cách bấm từng điểm lên preview video.
// -  Ảnh chỉ được áp dụng trong vùng đã vẽ; ngoài vùng giữ nguyên video.
// - Khuôn mặt: ảnh của bạn được dùng nguyên vẹn (giữ nguyên khuôn mặt).
// ============================================================ */

const state = {
  sourceUrl: null,
  video: null,
  layers: [],        // {id, name, img, visible}
  region: null,      // [{x,y}] normalized, set sau khi xác nhận
  regionDraft: [],   // điểm đang vẽ
  keepFace: true,
  outputFormat: 'video/mp4'
};

const sourceInput = document.getElementById('sourceFile');
const imageInput = document.getElementById('imageFiles');
const imageListEl = document.getElementById('imageList');
const sourceInfoEl = document.getElementById('sourceInfo');
const regionStatusEl = document.getElementById('regionStatus');
const confirmRegionBtn = document.getElementById('confirmRegion');
const exportBtn = document.getElementById('exportBtn');
const outFormatSelect = document.getElementById('outFormat');
const progressEl = document.getElementById('progress');
const progressWrap = document.getElementById('progressWrap');
const resultEl = document.getElementById('result');
const previewWrap = document.getElementById('previewWrap');
const previewCanvas = document.getElementById('previewCanvas');
const stageVideo = document.getElementById('stageVideo');
const stageWrap = document.getElementById('stageWrap');
const stageOverlay = document.getElementById('stageOverlay');

let previewCtx = null;
let previewVideo = null;

/* ---------------- Source video ---------------- */

sourceInput.addEventListener('change', (e) => {
  const f = e.target.files && e.target.files[0];
  if (!f) return;
  if (!/^video\//.test(f.type) && !/\.(mp4|webm|mov|mkv|avi)$/i.test(f.name)) {
    alert('Vui lòng chọn file video (mp4, webm, mov...).');
    return;
  }
  loadSource(f);
});

function loadSource(file) {
  if (state.video) {
    state.video.pause();
    state.video.src = '';
  }
  const url = URL.createObjectURL(file);
  state.sourceUrl = url;
  const video = document.createElement('video');
  video.src = url;
  video.crossOrigin = 'anonymous';
  video.playsInline = true;
  video.onloadedmetadata = () => {
    state.video = video;
    stageVideo.src = url;
    stageVideo.play().catch(() => {});
    stageVideo.onloadedmetadata = () => {
      stageVideo.play().catch(() => {});
    };
    stageVideo.onseeked = drawPreviewFrame;
    stageVideo.onplay = drawPreviewFrame;
    sourceInfoEl.textContent = `Đã tải video: ${video.videoWidth}×${video.videoHeight}, ${(video.duration || 0).toFixed(1)}s`;
    previewVideo = video;
    previewCanvas.width = video.videoWidth;
    previewCanvas.height = video.videoHeight;
    previewCtx = previewCanvas.getContext('2d');
    previewWrap.style.display = 'block';
    // vẽ khung vùng draft (nếu chưa xác nhận)
    renderRegionOverlay();
  };
  stageVideo.addEventListener('loadedmetadata', () => {
    stageVideo.play().catch(() => {});
  });
  stageVideo.addEventListener('seeked', drawPreviewFrame);
  stageVideo.addEventListener('play', drawPreviewFrame);
}

/* ---------------- Images (layers) ---------------- */

imageInput.addEventListener('change', (e) => {
  const files = e.target.files;
  if (!files || !files.length) return;
  for (const f of files) {
    if (!/^image\//.test(f.type) && !/\.(png|jpe?g|webp|gif)$/i.test(f.name)) {
      alert('Vui lòng chọn file ảnh (png, jpg, webp, gif).');
      continue;
    }
    const url = URL.createObjectURL(f);
    const img = new Image();
    img.onload = () => {
      state.layers.push({ id: Date.now() + '_' + Math.random().toString(36).slice(2, 7), name: f.name, img, visible: true });
      renderImageList();
    };
    img.onerror = () => alert('Không đọc được ảnh: ' + f.name);
    img.src = url;
  }
  e.target.value = '';
});

function renderImageList() {
  imageListEl.innerHTML = '';
  state.layers.forEach((l, i) => {
    const li = document.createElement('li');
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = l.visible;
    cb.title = 'Bật/tắt ảnh này';
    cb.addEventListener('change', () => { l.visible = cb.checked; });
    const name = document.createElement('span');
    name.textContent = `${i + 1}. ${l.name}`;
    const rm = document.createElement('button');
    rm.textContent = '✕';
    rm.title = 'Xóa ảnh này';
    rm.addEventListener('click', () => {
      state.layers = state.layers.filter((x) => x !== l);
      renderImageList();
    });
    li.appendChild(cb);
    li.appendChild(name);
    li.appendChild(rm);
    imageListEl.appendChild(li);
  });
}

/* ---------------- Vẽ vùng nhân vật ---------------- */

stageWrap.addEventListener('click', (e) => {
  if (!state.video) return;
  const rect = state.video.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return;
  const x = (e.clientX - rect.left) / rect.width;
  const y = (e.clientY - rect.top) / rect.height;
  if (x < -0.01 || x > 1.01 || y < -0.01 || y > 1.01) return;
  state.regionDraft.push({ x: Math.min(1, Math.max(0, x)), y: Math.min(1, Math.max(0, y)) });
  renderRegionOverlay();
});

confirmRegionBtn.addEventListener('click', () => {
  if (state.regionDraft.length < 3) {
    alert('Cần ít nhất 3 điểm để xác nhận vùng.');
    return;
  }
  state.region = state.regionDraft.slice();
  state.regionDraft = [];
  renderRegionOverlay();
  regionStatusEl.textContent = `Vùng đã xác nhận: ${state.region.length} điểm. Ảnh sẽ chỉ được áp dụng trong vùng này.`;
});

function renderRegionOverlay() {
  if (!state.video) return;
  const rect = state.video.getBoundingClientRect();
  const W = rect.width, H = rect.height;
  if (stageOverlay.width !== W || stageOverlay.height !== H) {
    stageOverlay.width = W;
    stageOverlay.height = H;
  }
  const ctx = stageOverlay.getContext('2d');
  ctx.clearRect(0, 0, W, H);
  const pts = (state.region || state.regionDraft || []).map((p) => ({ x: p.x * W, y: p.y * H }));
  if (pts.length >= 1) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.strokeStyle = '#ff4d4d';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  pts.forEach((p, i) => {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
    ctx.fillStyle = '#ff4d4d';
    ctx.fill();
  });
}

/* ---------------- Vẽ ảnh lên frame ---------------- */

function applyLayersToFrame(ctx, vw, vh) {
  if (!state.region || state.region.length < 3) return;
  const pts = state.region.map((p) => ({ x: p.x * vw, y: p.y * vh }));
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  const bw = maxX - minX, bh = maxY - minY;
  if (bw <= 0 || bh <= 0) return;
  ctx.save();
  // cắt ảnh theo vùng polygon
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.clip();
  for (const layer of state.layers) {
    if (!layer.visible || !layer.img || !layer.img.naturalWidth) continue;
    const img = layer.img;
    const iw = img.naturalWidth, ih = img.naturalHeight;
    // scale ảnh để phủ khoảng vùng bbox, giữ tỉ lệ, căn giữa bbox
    const scale = Math.min(bw / iw, bh / ih);
    if (scale <= 0) continue;
    const dw = iw * scale, dh = ih * scale;
    const dx = minX + (bw - dw) / 2;
    const dy = minY + (bh - dh) / 2;
    ctx.drawImage(img, dx, dy, dw, dh);
  }
  ctx.restore();
}

function drawPreviewFrame() {
  const video = state.video;
  if (!video || !previewCtx) return;
  const vw = video.videoWidth, vh = video.videoHeight;
  previewCtx.clearRect(0, 0, vw, vh);
  previewCtx.drawImage(video, 0, 0, vw, vh);
  if (state.region) applyLayersToFrame(previewCtx, vw, vh);
  else previewWrap.style.display = 'none';
}

stageVideo.addEventListener('seeked', drawPreviewFrame);
stageVideo.addEventListener('play', drawPreviewFrame);
stageVideo.addEventListener('loadeddata', drawPreviewFrame);

/* ---------------- Xuất video ---------------- */

outFormatSelect.addEventListener('change', (e) => { state.outputFormat = e.target.value; });

function pickMime() {
  if (state.outputFormat === 'video/mp4') {
    const mimes = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4'];
    return mimes.find((m) => MediaRecorder.isTypeSupported(m)) || '';
  }
  const mimes = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
  return mimes.find((m) => MediaRecorder.isTypeSupported(m)) || '';
}

function collectFrameTimes(video) {
  return new Promise((resolve) => {
    const times = [];
    if (typeof video.requestVideoFrameCallback === 'function') {
      const cbf = (t) => {
        if (t > (video.duration || 0) * 1000) {
          video.cancelVideoFrameCallback(cbf);
          resolve(times);
          return;
        }
        times.push(t);
      };
      video.requestVideoFrameCallback(cbf);
      video.currentTime = 0;
      const p = video.play();
      if (p && p.catch) p.catch(() => {});
    } else {
      // fallback: lấy mẫu mỗi ~1/24s
      const fps = 24;
      const step = 1000 / fps;
      let t = 0;
      const iv = setInterval(() => {
        if (t > (video.duration || 0) * 1000) {
          clearInterval(iv);
          resolve(times);
          return;
        }
        times.push(t);
        t += step;
      }, 0);
    }
  });
}

function seekTo(video, t) {
  return new Promise((resolve) => {
    if (Math.abs(video.currentTime - t) < 0.001) { resolve(); return; }
    const onSeek = () => {
      video.removeEventListener('seeked', onSeek);
      resolve();
    };
    video.addEventListener('seeked', onSeek);
    video.currentTime = t / 1000;
  });
}

function setProgress(p) {
  const pct = Math.round(p * 100);
  progressEl.textContent = pct + '%';
  progressWrap.style.display = 'block';
}

async function exportVideo() {
  const video = state.video;
  if (!video) { alert('Vui lòng tải video gốc trước.'); return; }
  if (!state.region || state.region.length < 3) { alert('Vui lòng vẽ vùng nhân vật (ít nhất 3 điểm).'); return; }
  if (!state.layers.length) { alert('Vui lòng tải ít nhất 1 ảnh.'); return; }

  const W = video.videoWidth, H = video.videoHeight;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // stream: canvas (video frames composited) + audio từ video
  const stream = new MediaStream();
  let canvasTrack = null;
  try {
    const cstream = canvas.captureStream();
    canvasTrack = cstream.getVideoTracks()[0];
    if (canvasTrack) stream.addTrack(canvasTrack);
  } catch (e) { /* bỏ qua */ }

  // cần video đang phát để audio của nó chảy vào AudioContext
  try { video.currentTime = 0; video.play(); } catch (e) {}

  let actx = null;
  try {
    actx = new AudioContext();
    const dest = actx.createMediaStreamDestination();
    const srcNode = actx.createMediaElementSource(video);
    srcNode.connect(dest);
    dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
  } catch (e) { /* audio sẽ mất */ }

  let mime = pickMime();
  if (!mime) {
    alert('Trình duyệt không hỗ trợ định dạng xuất: ' + (state.outputFormat === 'video/mp4' ? 'MP4' : 'WebM'));
    return;
  }

  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8_000_000 });
  const chunks = [];
  rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
  const stopped = new Promise((res) => { rec.onstop = res; });
  rec.start(250);

  const times = await collectFrameTimes(video);
  for (let i = 0; i < times.length; i++) {
    await seekTo(video, times[i]);
    ctx.drawImage(video, 0, 0, W, H);
    if (state.region) applyLayersToFrame(ctx, W, H);
    if (i % 5 === 0 || i === times.length - 1) setProgress(i / Math.max(1, times.length));
  }
  rec.stop();
  await stopped;

  const blob = new Blob(chunks, { type: mime.startsWith('video/mp4') ? 'video/mp4' : 'video/webm' });
  const url = URL.createObjectURL(blob);
  resultEl.innerHTML = `<a href="${url}" download="video-thu-nhan-vao.mp4">⬇️ Tải video kết quả (${(blob.size / 1024 / 1024).toFixed(1)} MB)</a>`;
  // reset video về đầu
  video.pause();
  try { await seekTo(video, 0); } catch (e) {}
}

exportBtn.addEventListener('click', exportVideo);

// nút xác nhận vùng: cập nhật trạng thái
confirmRegionBtn.addEventListener('click', () => {
  if (state.region && state.region.length >= 3) {
    regionStatusEl.textContent = `Vùng đã xác nhận: ${state.region.length} điểm. Ảnh sẽ chỉ được áp dụng trong vùng này.`;
  }
});
