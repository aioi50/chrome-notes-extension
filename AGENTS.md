# AGENTS.md - Chrome 笔记扩展开发指南

## 项目概述
Chrome Manifest V3 扩展，用于本地笔记管理和 WebDAV 备份（支持坚果云）。纯原生 JavaScript 实现，无构建工具。

## 文件结构
```
manifest.json   - Chrome 扩展配置（权限、入口点）
popup.html      - 主界面 HTML 结构
popup.css       - 样式（760x560 固定尺寸）
popup.js        - 全部业务逻辑（含图片粘贴/压缩/预览）
background.js   - 后台服务工作者（处理定时任务）
```

## 开发流程

### 加载扩展
1. 打开 `chrome://extensions/`
2. 开启「开发者模式」
3. 点击「加载已解压的扩展程序」
4. 选择本项目文件夹

### 测试修改
- 修改文件后，在扩展管理页面点击刷新按钮
- 无需构建步骤，直接修改源文件生效

## 技术要点

### 存储机制
- 使用 `chrome.storage.local` 存储所有数据
- 存储键：`chromeNotesWebdavState`
- 自动保存：350ms 防抖（`scheduleSave()`）

### 数据结构
```javascript
{
  version: 1,
  currentPageId: "uuid",
  pages: [{
    id, title,
    content,          // 正文；contentFormat 为 html 时是 HTML，为 text 时是旧版纯文本
    contentFormat,    // "html" | "text"（旧数据无该字段，按 text 处理）
    images: [{ id, name, type, dataUrl, bytes, createdAt }],
    createdAt, updatedAt
  }],
  webdav: { url, username, password, filename },
  autoBackup: { enabled, intervalHours, lastBackupTime }
}
```

### 图片存储机制（重要）
- 编辑器是 `contenteditable` 的 `#noteContent`，不是 textarea
- 正文里的图片只写 `<img data-img-id="...">` 占位，**不写 `src`**
- 图片 Base64 单独存放在 `page.images[].dataUrl`，渲染时由 `hydrateImages()` 回填 `src`
- 保存时 `serializeEditor()` 会克隆 DOM 并移除 `src`，避免 Base64 重复写入正文导致存储体积翻倍
- 图片压缩参数在 `popup.js` 顶部：`MAX_IMAGE_EDGE` / `IMAGE_QUALITY` / `MAX_IMAGE_BYTES`
- 粘贴、拖拽、网页图片抓取分别走 `insertImagesFromFiles()` / drop 事件 / `insertImagesFromHtml()`

### WebDAV 实现
- 使用原生 `fetch` API
- Basic Auth 认证（`btoa(unescape(encodeURIComponent(raw)))`）
- PUT 备份，GET 恢复
- **自动补全**：用户输入基础地址，自动添加 `notebook/` 目录

### 自动备份功能
- 使用 Chrome `alarms` API 实现定时任务
- 后台服务工作者 `background.js` 处理定时备份
- 可配置备份间隔（1-168 小时）
- 记录最后备份时间

## 注意事项

### 权限要求
- `storage` - 本地存储
- `unlimitedStorage` - 解除 10MB 存储上限（图片占用较大）
- `downloads` - JSON 导出
- `alarms` - 定时任务
- `<all_urls>` - WebDAV 请求，以及抓取粘贴内容中的网页图片

### 代码风格
- 纯函数式，无类/OOP
- 全局变量：`state`（当前状态）
- 所有 DOM 操作在 `render()` 函数中集中处理

### 常见修改点
- **UI 调整**：修改 `popup.css`（固定尺寸 760x560）
- **功能逻辑**：修改 `popup.js` 中的对应函数
- **图片处理**：调整 `popup.js` 顶部的压缩参数，或修改 `compressImage()`
- **自动备份**：修改 `background.js` 中的定时任务逻辑
- **新增权限**：更新 `manifest.json` 的 `permissions` 数组

## 调试方法
- 在扩展管理页面点击「检查视图」打开 DevTools
- 使用 `console.log` 调试（注意：popup 关闭时日志会丢失）
- 错误信息显示在页面底部状态栏（`#status` 元素）
- 后台日志：在扩展管理页面点击「检查视图」→「Service Worker」

## 无构建/测试工具
- 没有 package.json、npm 脚本
- 没有测试框架
- 没有代码格式化工具
- 直接编辑源文件即可