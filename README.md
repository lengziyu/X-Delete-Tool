# Tweet Cleaner for X

Tweet Cleaner for X 是一个免费的非官方 Chrome 扩展，用于帮助用户扫描并清理自己的 X 历史内容。扩展基于 Vue 3、TypeScript、Vite 和 Chrome Extension Manifest V3 开发，不需要服务器或账号系统，与 X Corp. 无隶属、授权或背书关系。

## 功能

- 删除回复（Reply）
- 删除原创推文（Tweet）
- 取消转发（Retweet）
- 按开始和结束日期筛选
- 自动滚动扫描、数据去重、扫描结果列表
- 2–5 秒随机删除间隔
- 删除进度、暂停与继续
- 使用 Chrome Storage 在本地恢复任务
- 自动适配系统暗色模式

## 本地开发

需要 Node.js 20.19+ 或 22.12+。

```bash
npm install
npm test
npm run build
```

开发时可以运行 `npm run dev` 预览 Popup UI；完整的扩展功能需要构建后在 Chrome 中加载。

## 安装方式

1. 打开 Chrome 的“扩展程序”页面（`chrome://extensions`）。
2. 开启右上角的“开发者模式”。
3. 点击“加载已解压的扩展程序”。
4. 选择项目生成的 `dist` 文件夹。
5. 登录 X，打开自己的个人主页（例如 `https://x.com/yourname`），再打开插件。

## 使用方式

1. 选择要清理的内容类型和时间范围。
2. 首次使用时阅读并确认本地数据处理说明。
3. 点击“开始扫描”，扫描时请保持当前登录账号自己的 X 个人主页打开。
4. 查看待处理列表并确认内容。
5. 点击“开始删除”，阅读不可恢复提示后再次确认。
6. 删除期间可以暂停；重新打开 Popup 后仍能看到保存在本地的进度。

> X 的页面结构会不定期调整。如果插件提示找不到操作按钮，请停止任务并升级插件，不要反复点击。扫描和删除期间不要手动切换 X 页面。

## 权限说明

- `storage`：在本地保存扫描结果和任务进度。
- `scripting`：扩展更新后，必要时将扫描脚本重新注入当前 X 页面。
- `https://x.com/*`：只在 X 网站中扫描和执行用户确认的操作。

## 隐私说明

- 所有数据只在浏览器本地处理。
- 不收集账号密码，不读取或保存 Cookie。
- 主页账号名和推文内容仅为当前任务保存在本地，不会上传。
- 不向任何第三方出售或共享数据。
- 只有用户主动点击扫描或删除后才会执行操作。
- 可以通过“清除本地任务记录”随时移除本地扫描数据。

完整说明见 [PRIVACY.md](PRIVACY.md)。

Chrome Web Store 表单与审核说明见 [STORE_LISTING.md](STORE_LISTING.md)。公开隐私页面模板位于 `docs/privacy.html`，可通过 GitHub Pages 部署后填写到 Developer Dashboard。

## 发布构建

运行 `npm run build` 后，将 `dist` 目录内容压缩为 `dist.zip`，即可用于 Chrome Web Store 开发者后台。商店上架还需要准备 1280 × 800 宣传图和功能截图。

## 后续规划

AI 低质量推文分析、未互关检测、粉丝增长分析、推文备份和 AI 回复助手不包含在当前版本中。
