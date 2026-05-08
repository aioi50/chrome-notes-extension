# 本地笔记 + WebDAV 备份 Chrome 扩展

一个简单易用的 Chrome 笔记扩展，支持本地保存和 WebDAV 云端备份（完美支持坚果云）。

## ✨ 功能特点

- 📝 **多页面笔记管理** - 新建、切换、重命名、删除多个笔记页面
- 💾 **本地自动保存** - 350ms 防抖自动保存到浏览器本地存储
- 📦 **JSON 导入/导出** - 方便数据迁移和备份
- ☁️ **WebDAV 备份/恢复** - 支持坚果云等 WebDAV 服务
- ⏰ **每天自动备份** - 可配置备份间隔，自动保存到云端
- 🔗 **地址自动补全** - 输入基础地址，自动添加 notebook 目录

## 📦 安装

### 从 GitHub 下载
1. 点击页面右上角的 `Code` 按钮
2. 选择 `Download ZIP`
3. 解压下载的文件

### 加载到 Chrome
1. 打开 Chrome 浏览器
2. 进入 `chrome://extensions/`
3. 开启右上角「开发者模式」
4. 点击「加载已解压的扩展程序」
5. 选择解压后的项目文件夹

## 🚀 使用方法

### 基本使用
1. 点击 Chrome 工具栏中的扩展图标
2. 在打开的笔记窗口中输入内容
3. 内容会自动保存到本地

### 多页面管理
- 点击左侧边栏的 `＋` 按钮新建页面
- 点击页面标题切换页面
- 点击 `删除` 按钮删除当前页面

### JSON 导入/导出
- 点击 `导出 JSON` 按钮下载备份文件
- 点击 `导入 JSON` 按钮恢复数据

## ☁️ 坚果云 WebDAV 配置

### 1. 获取坚果云应用密码
1. 登录 [坚果云网页版](https://www.jianguoyun.com/)
2. 点击右上角头像 → 「安全设置」
3. 找到「第三方应用管理」
4. 点击「添加应用密码」
5. 输入应用名称（如：Chrome笔记扩展）
6. 生成并复制应用密码

### 2. 配置扩展
1. 在扩展中展开「WebDAV 备份 / 恢复」
2. 填写配置：
   - **WebDAV 地址**：`https://dav.jianguoyun.com/dav/`
   - **用户名**：你的坚果云账号邮箱
   - **应用密码**：刚才生成的应用密码（不是登录密码）
   - **备份文件名**：`chrome-notes-backup.json`
3. 点击「保存配置」

### 3. 使用备份
- 点击「备份到 WebDAV」上传笔记到坚果云
- 点击「从 WebDAV 恢复」下载笔记到本地

## ⏰ 自动备份设置

### 启用自动备份
1. 展开「自动备份设置」
2. 勾选「启用每天自动备份」
3. 设置备份间隔（默认24小时）
4. 点击「保存配置」

### 查看备份状态
- 最后备份时间会显示在设置区域
- 自动备份会在后台定时执行

## 📁 数据说明

### 存储位置
- **本地数据**：使用 `chrome.storage.local` 存储在浏览器中
- **云端数据**：备份到你配置的 WebDAV 服务器

### 导出内容
导出的 JSON 文件包含：
- 所有页面标题和内容
- 当前页面 ID
- WebDAV 配置（密码会被包含）
- 自动备份配置

### 隐私说明
- 所有数据存储在你的浏览器本地
- WebDAV 备份仅发送到你配置的服务器
- 不收集任何个人信息
- 不追踪用户行为

## 🔧 技术细节

### 技术栈
- Chrome Manifest V3
- 纯原生 JavaScript（无框架依赖）
- chrome.storage.local API
- Chrome alarms API（定时任务）

### 权限说明
- `storage` - 本地数据存储
- `downloads` - JSON 文件导出
- `alarms` - 定时备份任务
- `<all_urls>` - WebDAV 请求（需要访问坚果云等服务器）

### 文件结构
```
manifest.json   - Chrome 扩展配置
popup.html      - 主界面 HTML
popup.css       - 样式文件
popup.js        - 主要业务逻辑
background.js   - 后台服务工作者
AGENTS.md       - 开发文档
README.md       - 项目说明
```

## 🐛 问题反馈

如果遇到问题或有建议，请在 [GitHub Issues](https://github.com/aioi50/chrome-notes-extension/issues) 提交。

## 📄 许可证

MIT License

## 🙏 致谢

感谢 [坚果云](https://www.jianguoyun.com/) 提供 WebDAV 服务支持。