const STORAGE_KEY = "chromeNotesWebdavState";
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
let state = structuredClone(defaultState);
let saveTimer = 0;
init();
async function init() {
  state = await loadState();
  if (state.pages.length === 0) {
    const page = createPage("未命名页面");
    state.pages.push(page);
    state.currentPageId = page.id;
    await saveStateNow();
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
    const page = getCurrentPage();
    if (!page) return;
    page.content = noteContent.value;
    page.updatedAt = new Date().toISOString();
    scheduleSave();
    renderPageList();
  });
  deletePageBtn.addEventListener("click", async () => {
    if (state.pages.length <= 1) {
      const page = getCurrentPage();
      if (!page) return;
      page.title = "未命名页面";
      page.content = "";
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
    ? merged.pages.filter(isValidPage)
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
function createPage(title) {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    title,
    content: "",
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
    meta.textContent = formatTime(page.updatedAt);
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
  noteContent.value = page?.content || "";
}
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
      setStatus("已导出 JSON");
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
  const pages = importedState.pages
    .filter(isValidPage)
    .map((page) => ({
      id: page.id || crypto.randomUUID(),
      title: page.title || "未命名页面",
      content: page.content || "",
      createdAt: page.createdAt || new Date().toISOString(),
      updatedAt: page.updatedAt || new Date().toISOString()
    }));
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