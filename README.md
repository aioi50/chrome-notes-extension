# 本地笔记 + WebDAV 备份 Chrome 扩展
## 功能
- 点击 Chrome 扩展图标打开笔记窗口
- 支持输入文字并自动保存
- 支持新建、切换、重命名、删除多个页面
- 使用 `chrome.storage.local` 本地持久化
- 支持 JSON 导入 / 导出
- 支持 WebDAV 备份 / 恢复，例如坚果云
## 安装
1. 打开 Chrome
2. 进入 `chrome://extensions/`
3. 开启右上角「开发者模式」
4. 点击「加载已解压的扩展程序」
5. 选择本项目文件夹
## 坚果云 WebDAV 设置
WebDAV 地址通常填写：
```txt
https://dav.jianguoyun.com/dav/
用户名填写坚果云账号邮箱。
密码不要填写坚果云登录密码，应填写坚果云里的「第三方应用管理」生成的应用授权密码。
备份文件名可以使用：
chrome-notes-backup.json
数据说明
导出的 JSON 里包含：
- 所有页面标题
- 所有页面正文
- 当前页面 ID
- WebDAV 配置
注意：为了简单可用，当前版本会把 WebDAV 配置一起保存在本地扩展存储里。
如果你不希望导出文件包含 WebDAV 密码，可以导出前先清空密码字段并保存配置。