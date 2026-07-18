# Chrome Web Store 上架填写建议

## 基本信息

- 名称：X 帖子清理器
- 分类：Productivity
- 单一用途：帮助已登录用户在 X 网页中扫描或本地导入归档、按条件筛选，并在明确确认后清理自己的历史帖子、回复、转发和喜欢。
- 官方关系：非官方工具，与 X Corp. 无隶属、授权或背书关系。

### 简短说明

非官方本地工具：扫描、筛选并清理自己的 X 历史帖子。

### 详细说明

X 帖子清理器是一款非官方、本地运行的 Chrome 扩展，帮助你筛选和清理自己在 X 上的历史内容。

你可以：

- 按类型筛选原创帖子、回复、转发和喜欢
- 按日期范围、关键词和保留白名单筛选内容
- 在清理前查看完整待处理列表，避免误操作
- 本地导入从 X 下载的数据归档，筛选较旧的历史内容

所有扫描结果、归档解析结果和任务进度仅在当前浏览器中处理，不会发送到开发者或第三方服务器。扩展不要求账号密码，不读取认证 Cookie，不包含广告、分析或跟踪服务。用户可选择下载 JSON 备份，默认不勾选；每次任务开始前都会显示数量和类型并要求再次确认，执行期间可随时暂停。

归档导入每批最多匹配 5,000 条，只读取账号、帖子与喜欢数据文件并跳过媒体文件。扩展通过 X 网页执行操作；处理间隔不能保证账号不受 X 平台限制。

本扩展是非官方工具，与 X Corp. 无隶属、授权或背书关系。

## 权限理由

- `storage`：仅用于在本地保存用户选择的筛选条件、扫描或归档匹配结果和任务进度，以支持暂停和刷新恢复。
- `scripting`：扩展安装或升级后，如果已打开的 X 标签页尚未载入内容脚本，用于在该 X 标签页注入扩展随包发布的本地 `content.js`。不下载或执行远程代码。
- `https://x.com/*`：只在 X 网站读取用户主动扫描的个人主页内容，并执行用户明确确认的清理操作。没有其他站点访问权限。

`activeTab` 已移除，因为现有功能不需要同时申请该权限和限定的 X host 权限。

## Privacy practices 建议

为了与代码行为和隐私政策保持一致，建议在 Developer Dashboard 中披露：

- Website content：帖子或喜欢内容的文字、ID、日期、类型和地址；只为筛选、展示、备份和清理功能在本地处理。
- Personally identifiable information / username：当前 X 用户名；只用于验证用户正在操作自己的主页。

同时声明：

- 数据不会传输到开发者或第三方服务器。
- 数据不会出售，不用于广告、信用评估或与单一用途无关的用途。
- 不允许人工读取数据。
- 遵守 Chrome Web Store User Data Policy 的 Limited Use 要求。

隐私政策必须部署到公开 HTTPS 地址，然后把该地址填写到 Developer Dashboard。可启用仓库的 GitHub Pages，将 `docs/privacy.html` 作为公开页面。

## 审核人员测试说明

1. 登录 X 并打开当前账号自己的个人主页。
2. 点击扩展并阅读首次使用的数据处理说明。
3. 选择较短日期范围，点击“开始扫描”。
4. 扫描会按所选类型切换“帖子”“回复”和“喜欢”时间线；结果只包含符合筛选且未命中白名单的内容。
5. “查看列表”不会修改 X 数据。
6. 可选择 X Archive ZIP 验证本地归档导入；文件不会上传。
7. 点击“开始删除”后仍会出现不可恢复确认；取消不会执行任何清理。
8. 真正清理仅在审核人员再次确认后发生；备份选项默认不勾选，执行时可暂停。

## 提交前人工清单

- 上传至少一张真实功能截图；不要仅使用概念图。
- 商店截图、标题、描述、隐私字段和实际功能保持一致。
- 填写有效支持网址和开发者联系邮箱。
- 确认隐私政策 URL 无需登录即可访问。
- 使用专门测试账号完成一次原创、回复、转发各一条的端到端测试。
- 不在商店素材中使用 X 官方 Logo、认证勾或暗示官方合作的措辞。
- 不宣传后续尚未实现的 AI、粉丝分析或账号增长功能，以免违反单一用途或误导性元数据规则。

## 参考规则

- [Chrome Web Store Program Policies](https://developer.chrome.com/docs/webstore/program-policies/policies)
- [Chrome Web Store User Data FAQ](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq)
- [Chrome Web Store Impersonation & Intellectual Property](https://developer.chrome.com/docs/webstore/program-policies/impersonation-and-intellectual-property)
- [X Automation Rules](https://help.x.com/en/rules-and-policies/x-automation)
