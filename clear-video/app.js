const form = document.querySelector("#download-form");
const input = document.querySelector("#video-url");
const button = document.querySelector("#submit-button");
const status = document.querySelector("#status");
const result = document.querySelector("#result");
const fileName = document.querySelector("#file-name");
const fileMeta = document.querySelector("#file-meta");
const downloadLink = document.querySelector("#download-link");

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
