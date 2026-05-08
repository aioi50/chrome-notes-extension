const STORAGE_KEY = "chromeNotesWebdavState";
const AUTO_BACKUP_ALARM = "autoBackupAlarm";

// 监听扩展安装或更新事件
chrome.runtime.onInstalled.addListener(() => {
  console.log("笔记扩展已安装/更新");
  setupAutoBackup();
});

// 监听浏览器启动事件
chrome.runtime.onStartup.addListener(() => {
  console.log("浏览器启动，检查自动备份设置");
  setupAutoBackup();
});

// 设置自动备份定时器
async function setupAutoBackup() {
  try {
    const result = await chrome.storage.local.get(STORAGE_KEY);
    const state = result[STORAGE_KEY];
    
    if (state && state.autoBackup && state.autoBackup.enabled) {
      // 清除现有的 alarm
      await chrome.alarms.clear(AUTO_BACKUP_ALARM);
      
      // 设置新的 alarm（每天执行一次）
      const delayInMinutes = state.autoBackup.intervalHours * 60 || 1440; // 默认24小时
      await chrome.alarms.create(AUTO_BACKUP_ALARM, {
        delayInMinutes: delayInMinutes,
        periodInMinutes: delayInMinutes
      });
      
      console.log(`自动备份已启用，每 ${delayInMinutes} 分钟执行一次`);
    } else {
      // 如果未启用，清除现有的 alarm
      await chrome.alarms.clear(AUTO_BACKUP_ALARM);
      console.log("自动备份已禁用");
    }
  } catch (error) {
    console.error("设置自动备份失败:", error);
  }
}

// 监听 alarm 事件
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === AUTO_BACKUP_ALARM) {
    console.log("触发自动备份");
    await performAutoBackup();
  }
});

// 执行自动备份
async function performAutoBackup() {
  try {
    const result = await chrome.storage.local.get(STORAGE_KEY);
    const state = result[STORAGE_KEY];
    
    if (!state || !state.webdav || !state.webdav.url) {
      console.log("WebDAV 配置不完整，跳过自动备份");
      return;
    }
    
    // 验证配置
    if (!state.webdav.username || !state.webdav.password || !state.webdav.filename) {
      console.log("WebDAV 配置不完整，跳过自动备份");
      return;
    }
    
    // 构建备份数据
    const backupPayload = {
      app: "chrome-notes-webdav",
      exportedAt: new Date().toISOString(),
      state: state
    };
    
    // 构建 WebDAV URL
    const baseUrl = state.webdav.url.endsWith("/") 
      ? state.webdav.url 
      : `${state.webdav.url}/`;
    const targetUrl = `${baseUrl}${encodeURIComponent(state.webdav.filename)}`;
    
    // 构建认证头
    const raw = `${state.webdav.username}:${state.webdav.password}`;
    const encoded = btoa(unescape(encodeURIComponent(raw)));
    const authHeader = `Basic ${encoded}`;
    
    // 执行备份
    const response = await fetch(targetUrl, {
      method: "PUT",
      headers: {
        "Authorization": authHeader,
        "Content-Type": "application/json;charset=utf-8"
      },
      body: JSON.stringify(backupPayload, null, 2)
    });
    
    if (response.ok) {
      console.log("自动备份成功");
      // 更新最后备份时间
      state.lastBackupTime = new Date().toISOString();
      await chrome.storage.local.set({ [STORAGE_KEY]: state });
    } else {
      console.error("自动备份失败:", response.status, response.statusText);
    }
  } catch (error) {
    console.error("自动备份出错:", error);
  }
}

// 监听来自 popup 的消息
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === "updateAutoBackup") {
    setupAutoBackup().then(() => {
      sendResponse({ success: true });
    }).catch(error => {
      sendResponse({ success: false, error: error.message });
    });
    return true; // 保持消息通道开放
  }
  
  if (message.action === "triggerBackup") {
    performAutoBackup().then(() => {
      sendResponse({ success: true });
    }).catch(error => {
      sendResponse({ success: false, error: error.message });
    });
    return true;
  }
});