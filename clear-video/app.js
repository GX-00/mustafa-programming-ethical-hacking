const form = document.querySelector("#download-form");
const input = document.querySelector("#video-url");
const button = document.querySelector("#submit-button");
const status = document.querySelector("#status");
const result = document.querySelector("#result");
const fileName = document.querySelector("#file-name");
const fileMeta = document.querySelector("#file-meta");
const downloadLink = document.querySelector("#download-link");

const videoFile = document.querySelector("#video-file");
const workspace = document.querySelector("#editor-workspace");
const video = document.querySelector("#source-video");
const canvas = document.querySelector("#preview-canvas");
const context = canvas.getContext("2d");
const editorStatus = document.querySelector("#editor-status");
const exportButton = document.querySelector("#export-video");
const exportDownload = document.querySelector("#export-download");
const selectionHint = document.querySelector(".selection-hint");
const togglePlayButton = document.querySelector("#toggle-play");
const seekSlider = document.querySelector("#seek-slider");
const videoTime = document.querySelector("#video-time");
const privacyNotice = document.querySelector("#privacy-notice");
let sourceUrl;
let outputUrl;
let selection;
let isSelecting = false;
let mode = "blur";
let animationFrame;

function showPrivacyNotice() {
  privacyNotice.hidden = false;
}

if (localStorage.getItem("clearvideo-privacy-notice-dismissed") !== "true") {
  showPrivacyNotice();
}

document.querySelector("#dismiss-privacy").addEventListener("click", () => {
  privacyNotice.hidden = true;
  localStorage.setItem("clearvideo-privacy-notice-dismissed", "true");
});
document.querySelector("#privacy-settings").addEventListener("click", showPrivacyNotice);

function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return "0:00";
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
}

function formatSize(bytes) {
  if (!bytes) return "حجم غير معروف";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  status.textContent = "";
  result.hidden = true;
  button.disabled = true;
  button.querySelector("span").textContent = "جاري الفحص...";

  try {
    const url = new URL(input.value.trim());
    if (!["http:", "https:"].includes(url.protocol)) {
      throw new Error("يُسمح بروابط HTTP وHTTPS فقط");
    }
    if (!/\.(mp4|webm|mov|m4v)$/i.test(url.pathname)) {
      throw new Error("أدخل رابط ملف فيديو مباشرًا ينتهي بصيغة MP4 أو WebM أو MOV");
    }

    const filename = decodeURIComponent(url.pathname.split("/").pop()) || "clear-video.mp4";
    fileName.textContent = filename;
    fileMeta.textContent = "رابط فيديو مباشر";
    downloadLink.href = url.href;
    downloadLink.target = "_blank";
    downloadLink.rel = "noopener";
    result.hidden = false;
  } catch (error) {
    status.textContent = error.message;
  } finally {
    button.disabled = false;
    button.querySelector("span").textContent = "تحميل الفيديو";
  }
});

function drawPreview() {
  if (!video.videoWidth || !video.videoHeight) return;
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.drawImage(video, 0, 0, canvas.width, canvas.height);
  if (selection) {
    const { x, y, width, height } = selection;
    context.fillStyle = "rgba(53, 225, 193, .2)";
    context.fillRect(x, y, width, height);
    context.strokeStyle = "#35e1c1";
    context.lineWidth = Math.max(2, canvas.width / 400);
    context.setLineDash([canvas.width / 100, canvas.width / 160]);
    context.strokeRect(x, y, width, height);
    context.setLineDash([]);
    selectionHint.hidden = true;
  } else {
    selectionHint.hidden = false;
  }
  if (!video.paused && !video.ended) {
    animationFrame = requestAnimationFrame(drawPreview);
  }
}

function setSelection(start, end) {
  const left = Math.max(0, Math.min(start.x, end.x));
  const top = Math.max(0, Math.min(start.y, end.y));
  const right = Math.min(canvas.width, Math.max(start.x, end.x));
  const bottom = Math.min(canvas.height, Math.max(start.y, end.y));
  if (right - left < 4 || bottom - top < 4) {
    selection = undefined;
  } else {
    selection = { x: left, y: top, width: right - left, height: bottom - top };
  }
  drawPreview();
  exportButton.disabled = !selection;
}

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: Math.max(0, Math.min(canvas.width, (event.clientX - rect.left) * canvas.width / rect.width)),
    y: Math.max(0, Math.min(canvas.height, (event.clientY - rect.top) * canvas.height / rect.height)),
  };
}

videoFile.addEventListener("change", () => {
  const file = videoFile.files?.[0];
  if (!file) return;
  if (!file.type.startsWith("video/")) {
    editorStatus.textContent = "اختار ملف فيديو صالحًا.";
    return;
  }

  if (sourceUrl) URL.revokeObjectURL(sourceUrl);
  if (outputUrl) URL.revokeObjectURL(outputUrl);
  sourceUrl = URL.createObjectURL(file);
  selection = undefined;
  exportDownload.hidden = true;
  editorStatus.textContent = "";
  video.src = sourceUrl;
  workspace.hidden = false;
  exportButton.disabled = true;
});

video.addEventListener("loadedmetadata", () => {
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  seekSlider.value = "0";
  videoTime.textContent = `0:00 / ${formatTime(video.duration)}`;
  drawPreview();
  video.play().catch(() => {
    editorStatus.textContent = "اضغط على معاينة الفيديو لبدء التشغيل.";
  });
});
video.addEventListener("play", () => {
  togglePlayButton.textContent = "إيقاف مؤقت";
  cancelAnimationFrame(animationFrame);
  drawPreview();
});
video.addEventListener("pause", () => {
  togglePlayButton.textContent = "تشغيل";
  drawPreview();
});
video.addEventListener("seeked", drawPreview);
video.addEventListener("timeupdate", () => {
  if (Number.isFinite(video.duration) && video.duration > 0) {
    seekSlider.value = String(Math.round(video.currentTime / video.duration * 1000));
    videoTime.textContent = `${formatTime(video.currentTime)} / ${formatTime(video.duration)}`;
  }
});
togglePlayButton.addEventListener("click", () => {
  if (video.paused) video.play().catch(() => {});
  else video.pause();
});
seekSlider.addEventListener("input", () => {
  if (Number.isFinite(video.duration) && video.duration > 0) {
    video.currentTime = Number(seekSlider.value) / 1000 * video.duration;
  }
});

canvas.addEventListener("pointerdown", (event) => {
  if (!video.videoWidth) return;
  isSelecting = true;
  canvas.setPointerCapture(event.pointerId);
  const point = canvasPoint(event);
  setSelection(point, point);
  canvas.dataset.selectionStart = `${point.x},${point.y}`;
});
canvas.addEventListener("pointermove", (event) => {
  if (!isSelecting) return;
  const [x, y] = canvas.dataset.selectionStart.split(",").map(Number);
  setSelection({ x, y }, canvasPoint(event));
});
canvas.addEventListener("pointerup", (event) => {
  if (!isSelecting) return;
  isSelecting = false;
  const [x, y] = canvas.dataset.selectionStart.split(",").map(Number);
  setSelection({ x, y }, canvasPoint(event));
  delete canvas.dataset.selectionStart;
});
canvas.addEventListener("pointercancel", () => {
  isSelecting = false;
  delete canvas.dataset.selectionStart;
});

document.querySelectorAll(".mode-button").forEach((modeButton) => {
  modeButton.addEventListener("click", () => {
    mode = modeButton.dataset.mode;
    document.querySelectorAll(".mode-button").forEach((item) => item.classList.toggle("active", item === modeButton));
  });
});

document.querySelector("#clear-selection").addEventListener("click", () => {
  selection = undefined;
  exportButton.disabled = true;
  drawPreview();
});

function renderFrame(outputContext, outputCanvas, blurCanvas) {
  if (mode === "crop") {
    outputContext.drawImage(
      video,
      selection.x,
      selection.y,
      selection.width,
      selection.height,
      0,
      0,
      outputCanvas.width,
      outputCanvas.height,
    );
    return;
  }
  outputContext.drawImage(video, 0, 0, outputCanvas.width, outputCanvas.height);
  const blockContext = blurCanvas.getContext("2d");
  blockContext.drawImage(
    video,
    selection.x,
    selection.y,
    selection.width,
    selection.height,
    0,
    0,
    blurCanvas.width,
    blurCanvas.height,
  );
  outputContext.imageSmoothingEnabled = false;
  outputContext.drawImage(blurCanvas, 0, 0, blurCanvas.width, blurCanvas.height, selection.x, selection.y, selection.width, selection.height);
  outputContext.imageSmoothingEnabled = true;
}

exportButton.addEventListener("click", async () => {
  if (!selection || !video.videoWidth) return;
  const crop = mode === "crop";
  const outputCanvas = document.createElement("canvas");
  outputCanvas.width = crop ? Math.round(selection.width) : canvas.width;
  outputCanvas.height = crop ? Math.round(selection.height) : canvas.height;
  const outputContext = outputCanvas.getContext("2d");
  const blurCanvas = document.createElement("canvas");
  blurCanvas.width = Math.max(2, Math.round(selection.width / 18));
  blurCanvas.height = Math.max(2, Math.round(selection.height / 18));
  const stream = outputCanvas.captureStream(30);
  const capture = video.captureStream?.() || video.mozCaptureStream?.();
  capture?.getAudioTracks().forEach((track) => stream.addTrack(track));

  const mimeType = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"]
    .find((type) => MediaRecorder.isTypeSupported(type));
  if (!mimeType) {
    editorStatus.textContent = "المتصفح لا يدعم تصدير WebM. جرّب Chrome أو Firefox.";
    return;
  }

  const chunks = [];
  let recorder;
  try {
    recorder = new MediaRecorder(stream, { mimeType });
  } catch {
    editorStatus.textContent = "تعذّر بدء التصدير في هذا المتصفح.";
    stream.getTracks().forEach((track) => track.stop());
    return;
  }
  recorder.addEventListener("dataavailable", (event) => {
    if (event.data.size) chunks.push(event.data);
  });
  let exportFailed = false;
  recorder.addEventListener("stop", () => {
    if (exportFailed) {
      stream.getTracks().forEach((track) => track.stop());
      exportButton.disabled = false;
      exportButton.textContent = "تصدير الفيديو";
      return;
    }
    const editedVideo = new Blob(chunks, { type: mimeType });
    if (outputUrl) URL.revokeObjectURL(outputUrl);
    outputUrl = URL.createObjectURL(editedVideo);
    exportDownload.href = outputUrl;
    exportDownload.download = `${videoFile.files[0].name.replace(/\.[^.]+$/, "")}-edited.webm`;
    exportDownload.hidden = false;
    editorStatus.textContent = "اكتمل التصدير. نزّل النسخة المعدّلة.";
    stream.getTracks().forEach((track) => track.stop());
    exportButton.disabled = false;
    exportButton.textContent = "تصدير الفيديو";
    video.pause();
    video.currentTime = 0;
  });

  exportButton.disabled = true;
  exportButton.textContent = "جاري التصدير...";
  exportDownload.hidden = true;
  editorStatus.textContent = capture?.getAudioTracks().length
    ? "يتم التصدير في متصفحك..."
    : "يتم التصدير بدون صوت في هذا المتصفح...";
  video.pause();
  video.currentTime = 0;
  await new Promise((resolve) => {
    if (video.readyState >= 2 && video.currentTime === 0) resolve();
    else video.addEventListener("seeked", resolve, { once: true });
  });
  renderFrame(outputContext, outputCanvas, blurCanvas);
  recorder.start(250);

  const paint = () => {
    if (!video.paused && !video.ended) {
      renderFrame(outputContext, outputCanvas, blurCanvas);
      requestAnimationFrame(paint);
    }
  };
  video.addEventListener("ended", () => {
    if (recorder.state !== "inactive") recorder.stop();
  }, { once: true });
  try {
    await video.play();
    paint();
  } catch {
    exportFailed = true;
    editorStatus.textContent = "تعذّر تشغيل الفيديو للتصدير.";
    if (recorder.state !== "inactive") recorder.stop();
  }
});
