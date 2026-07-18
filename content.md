# X Tweet Cleaner Chrome Extension 开发需求

## 项目介绍

开发一个免费的 Chrome 浏览器扩展插件，帮助 X(Twitter) 用户批量清理自己的历史推文。

第一版本只做浏览器插件，不开发服务器、不做账号系统。

目标：

- 用户登录 X 后，插件直接操作自己的账号
- 按时间范围筛选推文
- 支持删除回复、原创推文、转发
- 所有操作均在本地浏览器完成

核心原则：

- 不收集用户账号信息
- 不保存用户 Cookie
- 不上传用户推文数据
- 用户主动操作才执行删除

## 1.1 功能补充

- 支持取消喜欢（Like）
- 支持关键词保留白名单
- 支持在本地导入 X Archive ZIP、`tweets.js` 和 `like.js`
- 删除前可选下载 JSON 备份（默认不勾选），并支持导出处理记录
- 归档只在本机解析，不上传原始文件或解析结果


---

# 技术栈

使用：

- Vue 3
- TypeScript
- Vite
- Chrome Extension Manifest V3


项目结构：

```
x-tweet-cleaner/

├── src/
│
├── popup/
│   ├── App.vue
│   └── main.ts
│
├── content/
│   └── index.ts
│
├── background/
│   └── service.ts
│
├── utils/
│   ├── twitter.ts
│   └── storage.ts
│
├── manifest.json
├── vite.config.ts
└── package.json
```


---

# 第一版本功能需求


## 1. Chrome 插件 Popup 页面

设计简洁现代化 UI。


页面内容：

```
X Tweet Cleaner


删除类型：

☑ 回复 Reply
☐ 原推文 Tweet
☐ 转发 Retweet


开始时间：

[2025-01-01]


结束时间：

[2026-07-18]


[开始扫描]


扫描结果：

发现：

回复 532 条


[查看列表]


[开始删除]
```


要求：

- 支持暗色模式
- UI 简洁
- 类似现代 SaaS 工具


---

# 2. 扫描 X 推文


用户打开：

```
https://x.com/用户名
```


插件通过 Content Script 注入页面。


扫描用户历史推文。


需要获取：

- tweet id
- 发布时间
- 推文类型
- 推文内容


支持：

- 自动滚动加载更多推文
- 数据去重
- 保存扫描进度


---

# 3. 推文分类


支持三种类型：


## Reply

判断：

是否回复其他用户。


## Tweet

普通原创推文。


## Retweet

转发内容。


---

# 4. 时间过滤


用户选择：

```
开始时间：
2025-01-01


结束时间：
2026-07-18
```


过滤规则：

```javascript
startDate <= tweetDate <= endDate
```


---

# 5. 删除功能


调用 X 页面内部删除接口。


要求：

- 使用当前登录用户状态
- 不要求输入账号密码
- 不保存任何认证信息


删除流程：

```
选择删除类型

↓

扫描推文

↓

展示待删除列表

↓

用户确认

↓

开始删除

↓

显示进度

↓

完成
```


---

# 6. 删除安全机制


## 删除确认


删除前必须提示：

```
即将删除：

532 条回复

该操作无法恢复

是否继续？
```


避免误操作。


---

## 删除速度限制


不要连续快速删除。


默认：

```
每条删除间隔 2-5 秒随机
```


需要：

- 暂停按钮
- 继续按钮


---

# 7. 本地数据存储


使用：

Chrome Storage API


保存：

- 删除任务
- 已删除数量
- 当前进度
- 扫描结果


浏览器刷新后可以恢复任务。


---

# 8. 权限要求


只申请必要权限：

```
activeTab

storage

scripting

https://x.com/*
```


不要申请无关权限。


---

# 9. 隐私设计


插件说明：

```
所有操作均在浏览器本地执行。

不会：

- 收集账号密码
- 上传推文数据
- 保存用户信息

插件只在用户主动操作时运行。
```


---

# README 文档要求


生成 README.md。


包含：

## 项目介绍

X Tweet Cleaner 是一个免费的 Chrome 扩展，用于帮助用户清理 X 历史推文。


## 功能

- 删除回复
- 删除原创推文
- 删除转发
- 时间范围筛选
- 删除进度显示


## 安装方式

开发模式：

```
Chrome
→ 扩展程序
→ 开启开发者模式
→ 加载 dist 文件夹
```


## 隐私说明

说明：

- 数据只在本地处理
- 不上传用户数据
- 不保存账号信息


---

# 后续规划（暂不开发）


未来可能增加：

- AI 分析低质量推文
- 未互关检测
- 粉丝增长分析
- 推文备份
- AI 回复助手


最终方向：

X Creator Toolkit


---

# Chrome Web Store 上架准备


## 1. 注册开发者账号


Chrome Web Store Developer Dashboard：

https://chrome.google.com/webstore/devconsole


费用：

一次性 5 美元。


---

# 2. 准备发布文件


需要：

```
dist.zip
```


包含：

```
manifest.json

js

css

icons
```


---

# 3. 准备插件素材


## 图标

需要：

```
16x16

48x48

128x128
```


---

## 商店截图

准备：

截图：

1. 插件主页

2. 时间筛选页面

3. 扫描结果

4. 删除进度


---

## 宣传图片


推荐：

```
1280 × 800
```


内容：

```
X Tweet Cleaner

Clean your X history easily.

Delete tweets, replies and retweets safely.
```


---

# 4. 商店信息


名称：

```
X Tweet Cleaner
```


分类：

```
Productivity
```


英文介绍：

```
A free Chrome extension to clean your X(Twitter) history.

Delete tweets, replies and retweets safely.
All operations are performed locally in your browser.
```


---

# 5. Privacy Policy


必须提供隐私政策页面。


说明：

- 不收集个人数据
- 不上传推文
- 不出售数据
- 数据只保存在本地


---

# 开发计划


## Day 1

完成：

- Chrome Extension 框架
- Vue3 + TypeScript 配置


## Day 2

完成：

- 获取 X 页面推文


## Day 3

完成：

- 时间筛选
- 类型筛选


## Day 4

完成：

- 删除功能
- 删除队列


## Day 5

完成：

- UI 优化
- 暗色模式


## Day 6

测试：

- 不同账号
- 大量推文


## Day 7

发布：

- GitHub
- Chrome Web Store
- X 宣传


---

# 项目目标

第一版本目标：

做一个简单、免费、安全的 X 历史清理工具。

后续再根据用户需求扩展为：

X Creator Toolkit。
