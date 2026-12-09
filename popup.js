const STORAGE_KEY = "chromeNotesWebdavState";

// 图片处理参数：长边最大像素、压缩质量、单张图片压缩后体积上限
const MAX_IMAGE_EDGE = 1400;
const IMAGE_QUALITY = 0.86;
const MAX_IMAGE_BYTES = 3 * 1024 * 1024;

const defaultState = {
  version: 1,
  currentPageId: "",
  pages: [],
  webdav: {
    url: "https://dav.jianguoyun.com/dav/",
    username: "",
    password: "",
    filename: "chrome-notes-backup.json"
  },
  autoBackup: {
    enabled: false,
    intervalHours: 24,
    lastBackupTime: null
  }
};
const pageList = document.querySelector("#pageList");
const newPageBtn = document.querySelector("#newPageBtn");
const pageTitle = document.querySelector("#pageTitle");
const noteContent = document.querySelector("#noteContent");
const imageSummaryEl = document.querySelector("#imageSummary");
const deletePageBtn = document.querySelector("#deletePageBtn");
const exportBtn = document.querySelector("#exportBtn");
const importInput = document.querySelector("#importInput");
const statusEl = document.querySelector("#status");
const webdavUrl = document.querySelector("#webdavUrl");
const webdavUsername = document.querySelector("#webdavUsername");
const webdavPassword = document.querySelector("#webdavPassword");
const webdavFilename = document.querySelector("#webdavFilename");
const saveWebdavConfigBtn = document.querySelector("#saveWebdavConfigBtn");
const backupBtn = document.querySelector("#backupBtn");
const restoreBtn = document.querySelector("#restoreBtn");
const autoBackupEnabled = document.querySelector("#autoBackupEnabled");
const autoBackupInterval = document.querySelector("#autoBackupInterval");
const lastBackupTimeEl = document.querySelector("#lastBackupTime");
const lightbox = document.querySelector("#lightbox");
const lightboxImage = document.querySelector("#lightboxImage");
const lightboxDeleteBtn = document.querySelector("#lightboxDeleteBtn");
const lightboxCloseBtn = document.querySelector("#lightboxCloseBtn");

let state = structuredClone(defaultState);
let saveTimer = 0;
let lightboxImageId = "";

init();

async function init() {
  state = await loadState();
  if (state.pages.length === 0) {
    const page = createPage("未命名页面");
    state.pages.push(page);
    state.currentPageId = page.id;
    await saveStateNow();
  }
  // 让回车插入 <br> 而不是嵌套 <div>，保持存储内容干净
  try {
    document.execCommand("defaultParagraphSeparator", false, "br");
  } catch (error) {
    console.warn("设置段落分隔符失败:", error);
  }
  bindEvents();
  render();
  setStatus("已加载，本地自动保存已启用");
}

function bindEvents() {
  newPageBtn.addEventListener("click", async () => {
    const page = createPage(`新页面 ${state.pages.length + 1}`);
    state.pages.unshift(page);
    state.currentPageId = page.id;
    await saveStateNow();
    render();
    pageTitle.focus();
    pageTitle.select();
    setStatus("已新建页面");
  });

  pageTitle.addEventListener("input", () => {
    const page = getCurrentPage();
    if (!page) return;
    page.title = pageTitle.value.trimStart() || "未命名页面";
    page.updatedAt = new Date().toISOString();
    scheduleSave();
    renderPageList();
  });

  noteContent.addEventListener("input", () => {
    handleContentChanged();
  });

  // 粘贴：优先取剪贴板里的图片，其次尝试抓取网页 HTML 中的图片，最后按纯文本插入
  noteContent.addEventListener("paste", (event) => {
    const clipboard = event.clipboardData;
    if (!clipboard) return;

    const imageFiles = [];
    for (const item of Array.from(clipboard.items || [])) {
      if (item.kind === "file" && item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) imageFiles.push(file);
      }
    }
    const html = clipboard.getData("text/html");
    const text = clipboard.getData("text/plain");

    if (imageFiles.length > 0) {
      event.preventDefault();
      insertImagesFromFiles(imageFiles);
      return;
    }
    if (html && /<img[\s>]/i.test(html)) {
      event.preventDefault();
      insertImagesFromHtml(html, text);
      return;
    }
    if (text) {
      // 只取纯文本，避免把外部网页样式一起粘进来
      event.preventDefault();
      insertPlainText(text);
    }
  });

  // 拖拽图片到编辑器
  noteContent.addEventListener("dragover", (event) => {
    const items = Array.from(event.dataTransfer?.items || []);
    if (items.some((item) => item.kind === "file")) {
      event.preventDefault();
      noteContent.classList.add("is-dragover");
    }
  });
  noteContent.addEventListener("dragleave", () => {
    noteContent.classList.remove("is-dragover");
  });
  noteContent.addEventListener("drop", (event) => {
    noteContent.classList.remove("is-dragover");
    const files = Array.from(event.dataTransfer?.files || []).filter((file) =>
      file.type.startsWith("image/")
    );
    if (files.length === 0) return;
    event.preventDefault();
    insertImagesFromFiles(files);
  });

  // 点击图片打开预览
  noteContent.addEventListener("click", (event) => {
    const image = event.target.closest?.("img[data-img-id]");
    if (!image) return;
    event.preventDefault();
    openLightbox(image.dataset.imgId);
  });

  lightboxCloseBtn.addEventListener("click", closeLightbox);
  lightboxDeleteBtn.addEventListener("click", deleteLightboxImage);
  lightbox.addEventListener("click", (event) => {
    if (event.target === lightbox) closeLightbox();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !lightbox.classList.contains("hidden")) {
      closeLightbox();
    }
  });

  deletePageBtn.addEventListener("click", async () => {
    if (state.pages.length <= 1) {
      const page = getCurrentPage();
      if (!page) return;
      page.title = "未命名页面";
      page.content = "";
      page.contentFormat = "html";
      page.images = [];
      page.updatedAt = new Date().toISOString();
      await saveStateNow();
      render();
      setStatus("至少保留一个页面，已清空当前页面");
      return;
    }
    const currentIndex = state.pages.findIndex((page) => page.id === state.currentPageId);
    if (currentIndex < 0) return;
    state.pages.splice(currentIndex, 1);
    const nextPage = state.pages[Math.max(0, currentIndex - 1)];
    state.currentPageId = nextPage.id;
    await saveStateNow();
    render();
    setStatus("已删除页面");
  });

  exportBtn.addEventListener("click", exportJson);
  importInput.addEventListener("change", importJson);

  saveWebdavConfigBtn.addEventListener("click", async () => {
    updateWebdavConfigFromForm();
    await saveStateNow();
    setStatus("WebDAV 配置已保存");
  });

  backupBtn.addEventListener("click", async () => {
    updateWebdavConfigFromForm();
    await saveStateNow();
    await backupToWebdav();
  });

  restoreBtn.addEventListener("click", async () => {
    updateWebdavConfigFromForm();
    await restoreFromWebdav();
  });

  autoBackupEnabled.addEventListener("change", async () => {
    state.autoBackup.enabled = autoBackupEnabled.checked;
    await saveStateNow();
    await updateAutoBackupAlarm();
    setStatus(autoBackupEnabled.checked ? "自动备份已启用" : "自动备份已禁用");
  });

  autoBackupInterval.addEventListener("change", async () => {
    state.autoBackup.intervalHours = parseInt(autoBackupInterval.value) || 24;
    await saveStateNow();
    await updateAutoBackupAlarm();
    setStatus(`自动备份间隔已设置为 ${state.autoBackup.intervalHours} 小时`);
  });
}

async function loadState() {
  const result = await chrome.storage.local.get(STORAGE_KEY);
  const saved = result[STORAGE_KEY];
  if (!saved || typeof saved !== "object") {
    return structuredClone(defaultState);
  }
  const merged = {
    ...structuredClone(defaultState),
    ...saved,
    webdav: {
      ...defaultState.webdav,
      ...(saved.webdav || {})
    },
    autoBackup: {
      ...defaultState.autoBackup,
      ...(saved.autoBackup || {})
    }
  };
  merged.pages = Array.isArray(merged.pages)
    ? merged.pages.filter(isValidPage).map(normalizePage)
    : [];
  if (!merged.currentPageId || !merged.pages.some((page) => page.id === merged.currentPageId)) {
    merged.currentPageId = merged.pages[0]?.id || "";
  }
  return merged;
}

function isValidPage(page) {
  return (
    page &&
    typeof page.id === "string" &&
    typeof page.title === "string" &&
    typeof page.content === "string"
  );
}

function isValidImage(image) {
  return (
    image &&
    typeof image.id === "string" &&
    typeof image.dataUrl === "string" &&
    image.dataUrl.startsWith("data:image/")
  );
}

// 统一页面结构，兼容没有 contentFormat / images 的旧数据
function normalizePage(page) {
  const now = new Date().toISOString();
  return {
    id: page.id || crypto.randomUUID(),
    title: page.title || "未命名页面",
    content: typeof page.content === "string" ? page.content : "",
    contentFormat: page.contentFormat === "html" ? "html" : "text",
    images: Array.isArray(page.images)
      ? page.images.filter(isValidImage).map((image) => ({
          id: image.id,
          name: typeof image.name === "string" ? image.name : "图片",
          type: typeof image.type === "string" ? image.type : "image/png",
          dataUrl: image.dataUrl,
          bytes:
            typeof image.bytes === "number" ? image.bytes : estimateDataUrlBytes(image.dataUrl),
          createdAt: image.createdAt || now
        }))
      : [],
    createdAt: page.createdAt || now,
    updatedAt: page.updatedAt || now
  };
}

function createPage(title) {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    title,
    content: "",
    contentFormat: "html",
    images: [],
    createdAt: now,
    updatedAt: now
  };
}

function getCurrentPage() {
  return state.pages.find((page) => page.id === state.currentPageId);
}

function render() {
  renderPageList();
  renderEditor();
  renderWebdavConfig();
  renderAutoBackupConfig();
}

function renderPageList() {
  pageList.innerHTML = "";
  for (const page of state.pages) {
    const item = document.createElement("button");
    item.className = `page-item${page.id === state.currentPageId ? " active" : ""}`;
    item.type = "button";
    const title = document.createElement("div");
    title.className = "page-item-title";
    title.textContent = page.title || "未命名页面";
    const meta = document.createElement("div");
    meta.className = "page-item-meta";
    const imageCount = page.images?.length || 0;
    meta.textContent = imageCount
      ? `${formatTime(page.updatedAt)} · ${imageCount} 图`
      : formatTime(page.updatedAt);
    item.append(title, meta);
    item.addEventListener("click", async () => {
      state.currentPageId = page.id;
      await saveStateNow();
      render();
      setStatus(`已切换到：${page.title || "未命名页面"}`);
    });
    pageList.appendChild(item);
  }
}

function renderEditor() {
  const page = getCurrentPage();
  pageTitle.value = page?.title || "";
  if (!page) {
    noteContent.innerHTML = "";
    updateImageSummary();
    return;
  }
  noteContent.innerHTML =
    page.contentFormat === "html" ? page.content : textToHtml(page.content);
  hydrateImages(page);
  updateImageSummary();
}

// 把 page.images 里的 dataUrl 回填到编辑器中的占位 img 上
function hydrateImages(page) {
  const records = page.images || [];
  for (const image of noteContent.querySelectorAll("img[data-img-id]")) {
    const record = records.find((item) => item.id === image.dataset.imgId);
    if (record) {
      image.src = record.dataUrl;
      image.alt = record.name || "图片";
      image.classList.add("note-image");
    } else {
      // 图片数据已丢失，移除空白占位
      image.remove();
    }
  }
}

// 序列化编辑器内容：移除 dataUrl，只保留 data-img-id，避免图片体积写进正文
function serializeEditor() {
  const clone = noteContent.cloneNode(true);
  for (const image of clone.querySelectorAll("img[data-img-id]")) {
    image.removeAttribute("src");
    image.removeAttribute("alt");
    image.removeAttribute("class");
  }
  return clone.innerHTML;
}

function handleContentChanged() {
  const page = getCurrentPage();
  if (!page) return;
  page.content = serializeEditor();
  page.contentFormat = "html";
  page.updatedAt = new Date().toISOString();
  scheduleSave();
  renderPageList();
  updateImageSummary();
}

function updateImageSummary() {
  const page = getCurrentPage();
  const images = page?.images || [];
  if (images.length === 0) {
    imageSummaryEl.textContent = "支持直接粘贴（Ctrl+V）或拖入图片";
    return;
  }
  const totalBytes = images.reduce(
    (sum, image) => sum + (image.bytes || estimateDataUrlBytes(image.dataUrl)),
    0
  );
  imageSummaryEl.textContent = `本页图片 ${images.length} 张，约 ${formatBytes(totalBytes)} · 点击图片可预览 / 删除`;
}

// ---------- 图片处理 ----------

async function insertImagesFromFiles(files) {
  const page = getCurrentPage();
  if (!page) return;
  setStatus("正在处理图片…");
  let inserted = 0;
  const failed = [];
  for (const file of files) {
    try {
      const record = await buildImageRecord(file);
      page.images.push(record);
      insertImageAtCursor(record);
      inserted += 1;
    } catch (error) {
      failed.push(getErrorMessage(error));
    }
  }
  if (inserted > 0) {
    handleContentChanged();
    await saveStateNow();
    const extra = failed.length ? `，${failed.length} 张失败` : "";
    setStatus(`已插入 ${inserted} 张图片（压缩后保存到本地${extra}）`);
  } else {
    setStatus(`图片插入失败：${failed[0] || "未知错误"}`);
  }
}

async function insertImagesFromHtml(html, fallbackText) {
  const page = getCurrentPage();
  if (!page) return;
  const doc = new DOMParser().parseFromString(html, "text/html");
  const sources = Array.from(doc.querySelectorAll("img"))
    .map((image) => image.getAttribute("src"))
    .filter((src) => src && /^https?:/i.test(src))
    .slice(0, 20);

  if (sources.length === 0) {
    if (fallbackText) insertPlainText(fallbackText);
    return;
  }

  setStatus("正在抓取网页图片…");
  let inserted = 0;
  for (const src of sources) {
    try {
      const response = await fetch(src);
      if (!response.ok) continue;
      const blob = await response.blob();
      if (!blob.type.startsWith("image/")) continue;
      const file = new File([blob], "web-image", { type: blob.type });
      const record = await buildImageRecord(file);
      page.images.push(record);
      insertImageAtCursor(record);
      inserted += 1;
    } catch (error) {
      // 跨域或防盗链直接跳过，不影响其它图片
    }
  }

  if (inserted > 0) {
    handleContentChanged();
    await saveStateNow();
    setStatus(`已抓取并插入 ${inserted} 张网页图片`);
  } else if (fallbackText) {
    insertPlainText(fallbackText);
    setStatus("网页图片无法抓取，已按纯文本粘贴");
  } else {
    setStatus("网页图片无法抓取（可能被防盗链或跨域限制）");
  }
}

function insertPlainText(text) {
  noteContent.focus();
  document.execCommand("insertText", false, text);
}

function insertImageAtCursor(record) {
  const html = `<img class="note-image" data-img-id="${record.id}" src="${record.dataUrl}" alt="${escapeAttr(
    record.name
  )}">`;
  noteContent.focus();
  const selection = window.getSelection();
  const hasRange =
    selection && selection.rangeCount > 0 && noteContent.contains(selection.anchorNode);
  if (!hasRange) {
    noteContent.insertAdjacentHTML("beforeend", `${html}<br>`);
    return;
  }
  document.execCommand("insertHTML", false, html);
  const image = noteContent.querySelector(`img[data-img-id="${record.id}"]`);
  if (image) placeCaretAfter(image);
}

function placeCaretAfter(node) {
  const range = document.createRange();
  range.setStartAfter(node);
  range.collapse(true);
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
}

async function buildImageRecord(file) {
  const dataUrl = await compressImage(file);
  return {
    id: crypto.randomUUID(),
    name: file.name || `粘贴图片-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}`,
    type: file.type || "image/png",
    dataUrl,
    bytes: estimateDataUrlBytes(dataUrl),
    createdAt: new Date().toISOString()
  };
}

// 压缩图片：长边限制 + 有损压缩，避免把原图几 MB 直接塞进本地存储
async function compressImage(file) {
  const type = file.type || "";
  if (type === "image/svg+xml") {
    return readFileAsDataUrl(file);
  }
  // 小体积 GIF 原样保留（保住动画）
  if (type === "image/gif" && file.size <= MAX_IMAGE_BYTES) {
    return readFileAsDataUrl(file);
  }

  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch (error) {
    return readFileAsDataUrl(file);
  }

  const longestEdge = Math.max(bitmap.width, bitmap.height);
  const scale = longestEdge > MAX_IMAGE_EDGE ? MAX_IMAGE_EDGE / longestEdge : 1;
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) {
    bitmap.close?.();
    return readFileAsDataUrl(file);
  }
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close?.();

  const supportsWebp = canvas.toDataURL("image/webp").startsWith("data:image/webp");
  const hasAlpha = type === "image/png" || type === "image/webp" || type === "image/gif";
  const mime = supportsWebp ? "image/webp" : hasAlpha ? "image/png" : "image/jpeg";

  let quality = IMAGE_QUALITY;
  let dataUrl = canvas.toDataURL(mime, quality);
  while (estimateDataUrlBytes(dataUrl) > MAX_IMAGE_BYTES && quality > 0.4) {
    quality -= 0.12;
    dataUrl = canvas.toDataURL(mime, quality);
  }

  // 压缩结果反而更大时退回原图（例如本来就是很小的 PNG）
  const originalDataUrl = await readFileAsDataUrl(file);
  return estimateDataUrlBytes(originalDataUrl) < estimateDataUrlBytes(dataUrl)
    ? originalDataUrl
    : dataUrl;
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error || new Error("读取图片失败"));
    reader.readAsDataURL(file);
  });
}

function estimateDataUrlBytes(dataUrl) {
  const commaIndex = dataUrl.indexOf(",");
  const body = commaIndex >= 0 ? dataUrl.slice(commaIndex + 1) : dataUrl;
  return Math.round((body.length * 3) / 4);
}

function openLightbox(imageId) {
  const page = getCurrentPage();
  const record = page?.images.find((image) => image.id === imageId);
  if (!record) return;
  lightboxImageId = imageId;
  lightboxImage.src = record.dataUrl;
  lightbox.classList.remove("hidden");
}

function closeLightbox() {
  lightbox.classList.add("hidden");
  lightboxImage.removeAttribute("src");
  lightboxImageId = "";
}

async function deleteLightboxImage() {
  const page = getCurrentPage();
  const imageId = lightboxImageId;
  if (!page || !imageId) return;
  page.images = (page.images || []).filter((image) => image.id !== imageId);
  for (const element of noteContent.querySelectorAll(`img[data-img-id="${imageId}"]`)) {
    element.remove();
  }
  closeLightbox();
  handleContentChanged();
  await saveStateNow();
  setStatus("已删除图片");
}

// ---------- 配置与备份 ----------

function renderWebdavConfig() {
  webdavUrl.value = state.webdav.url;
  webdavUsername.value = state.webdav.username;
  webdavPassword.value = state.webdav.password;
  webdavFilename.value = state.webdav.filename;
}

function renderAutoBackupConfig() {
  autoBackupEnabled.checked = state.autoBackup.enabled;
  autoBackupInterval.value = state.autoBackup.intervalHours;
  if (state.autoBackup.lastBackupTime) {
    lastBackupTimeEl.textContent = `上次备份：${formatTime(state.autoBackup.lastBackupTime)}`;
  } else {
    lastBackupTimeEl.textContent = "尚未备份";
  }
}

function updateWebdavConfigFromForm() {
  let url = webdavUrl.value.trim();

  // 自动补全 notebook 目录
  if (url && !url.includes("notebook")) {
    // 确保 URL 以斜杠结尾
    if (!url.endsWith("/")) {
      url += "/";
    }
    // 添加 notebook 目录
    url += "notebook/";
  }

  state.webdav = {
    url: url,
    username: webdavUsername.value.trim(),
    password: webdavPassword.value,
    filename: webdavFilename.value.trim() || "chrome-notes-backup.json"
  };
}

async function updateAutoBackupAlarm() {
  try {
    await chrome.runtime.sendMessage({
      action: "updateAutoBackup"
    });
  } catch (error) {
    console.error("更新自动备份定时器失败:", error);
  }
}

function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    await saveStateNow();
    setStatus("已自动保存到本地");
  }, 350);
}

async function saveStateNow() {
  await chrome.storage.local.set({
    [STORAGE_KEY]: state
  });
}

function exportJson() {
  const backup = buildBackupPayload();
  const blob = new Blob([JSON.stringify(backup, null, 2)], {
    type: "application/json;charset=utf-8"
  });
  const url = URL.createObjectURL(blob);
  const filename = `chrome-notes-${new Date().toISOString().slice(0, 10)}.json`;
  chrome.downloads.download(
    {
      url,
      filename,
      saveAs: true
    },
    () => {
      URL.revokeObjectURL(url);
      const imageCount = state.pages.reduce((sum, page) => sum + (page.images?.length || 0), 0);
      setStatus(
        imageCount > 0 ? `已导出 JSON（含 ${imageCount} 张图片）` : "已导出 JSON"
      );
    }
  );
}

async function importJson(event) {
  const file = event.target.files?.[0];
  event.target.value = "";
  if (!file) return;
  try {
    const text = await file.text();
    const imported = JSON.parse(text);
    const normalized = normalizeImportedState(imported);
    state = normalized;
    await saveStateNow();
    render();
    setStatus("导入成功，数据已保存到本地");
  } catch (error) {
    setStatus(`导入失败：${getErrorMessage(error)}`);
  }
}

function buildBackupPayload() {
  return {
    app: "chrome-notes-webdav",
    exportedAt: new Date().toISOString(),
    state
  };
}

function normalizeImportedState(payload) {
  const importedState = payload?.state || payload;
  if (!importedState || !Array.isArray(importedState.pages)) {
    throw new Error("文件格式不正确，未找到 pages 数据");
  }
  const pages = importedState.pages.filter(isValidPage).map(normalizePage);
  if (pages.length === 0) {
    pages.push(createPage("未命名页面"));
  }
  const currentPageId = pages.some((page) => page.id === importedState.currentPageId)
    ? importedState.currentPageId
    : pages[0].id;
  return {
    ...structuredClone(defaultState),
    ...importedState,
    pages,
    currentPageId,
    webdav: {
      ...defaultState.webdav,
      ...(importedState.webdav || {})
    },
    autoBackup: {
      ...defaultState.autoBackup,
      ...(importedState.autoBackup || {})
    }
  };
}

async function backupToWebdav() {
  try {
    validateWebdavConfig();
    const targetUrl = buildWebdavFileUrl();
    const response = await fetch(targetUrl, {
      method: "PUT",
      headers: {
        Authorization: buildBasicAuthHeader(),
        "Content-Type": "application/json;charset=utf-8"
      },
      body: JSON.stringify(buildBackupPayload(), null, 2)
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} ${response.statusText}`);
    }
    // 更新最后备份时间
    state.autoBackup.lastBackupTime = new Date().toISOString();
    await saveStateNow();
    renderAutoBackupConfig();
    setStatus("WebDAV 备份成功");
  } catch (error) {
    setStatus(`WebDAV 备份失败：${getErrorMessage(error)}`);
  }
}

async function restoreFromWebdav() {
  try {
    validateWebdavConfig();
    const response = await fetch(buildWebdavFileUrl(), {
      method: "GET",
      headers: {
        Authorization: buildBasicAuthHeader()
      }
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} ${response.statusText}`);
    }
    const payload = await response.json();
    state = normalizeImportedState(payload);
    await saveStateNow();
    render();
    setStatus("WebDAV 恢复成功");
  } catch (error) {
    setStatus(`WebDAV 恢复失败：${getErrorMessage(error)}`);
  }
}

function validateWebdavConfig() {
  if (!state.webdav.url) {
    throw new Error("请填写 WebDAV 地址");
  }
  if (!state.webdav.username) {
    throw new Error("请填写用户名");
  }
  if (!state.webdav.password) {
    throw new Error("请填写应用密码 / 授权密码");
  }
  if (!state.webdav.filename) {
    throw new Error("请填写备份文件名");
  }
}

function buildWebdavFileUrl() {
  const baseUrl = state.webdav.url.endsWith("/")
    ? state.webdav.url
    : `${state.webdav.url}/`;
  return `${baseUrl}${encodeURIComponent(state.webdav.filename)}`;
}

function buildBasicAuthHeader() {
  const raw = `${state.webdav.username}:${state.webdav.password}`;
  const encoded = btoa(unescape(encodeURIComponent(raw)));
  return `Basic ${encoded}`;
}

// ---------- 工具函数 ----------

function textToHtml(text) {
  if (!text) return "";
  return escapeHtml(text).replace(/\r\n|\r|\n/g, "<br>");
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => {
    const map = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    };
    return map[char];
  });
}

function escapeAttr(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;");
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatTime(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  }).format(date);
}

function setStatus(message) {
  statusEl.textContent = message;
}

function getErrorMessage(error) {
  if (error instanceof Error) {
    return error.message;
  }
  return String(error);
}
