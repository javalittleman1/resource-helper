# Changelog

## 1.3.1 — 2026-12-06

### 修复

- 用户脚本元数据新增 `@updateURL` 和 `@downloadURL`，固定指向 Greasy Fork 的稳定更新地址，避免 GitHub Release 安装后无法收到新版本。
- README 增加 Tampermonkey 更新说明：从 GitHub 具体版本 Release 链接安装的旧版本没有更新地址，需要从 Greasy Fork 或 `releases/latest/download` 稳定链接重装一次。
- GitHub Release 安装说明改用稳定链接 `releases/latest/download/resource-helper.user.js`。

## 1.3.0 — 2026-12-06

### 改进

- 打包下载限制调整为 **200 个文件 / 1GB**，提示文案同步更新。
- 文件类型识别优先使用页面声明的 MIME：`<source type="image/webp">` 等会把 `.jpg` URL 正确识别为 WEBP；后续发现 MIME 时也会更新已存在条目的扩展名。
- 增强 URL 类型解析：
  - 支持 `photo.webp!small`、`photo.webp@2x`、`photo.webp;foo` 等 CDN 后缀。
  - 支持 `/photo.webp/800x600` 这类把尺寸放在扩展名后的路径。
  - 支持 `?format=webp`、`?fm=jpg`、`?type=image/webp`、`?output=webp` 等参数。
  - 支持 `imageMogr2/format/webp`、`x-oss-process=image/format,webp` 等图片处理语法。
  - 支持 `/_next/image?url=%2Fphoto.webp&w=640` 等图片代理/优化器嵌套 URL。
- 「补全大小」改为「补全信息」：除文件大小外，还会读取响应 `Content-Type`，补全未知文件类型（含 WEBP、AVIF 等）。
- 类型识别顺序：页面 MIME → URL 提示 → `Content-Type` 补全；三者都没有时才显示「未知」。

### 工程

- 新增 URL 类型解析、MIME 优先级和 `fetchMetadata` 的单元测试。
- E2E 新增图片代理 URL 和 `source type="image/webp"` 的类型识别断言。
- 单元测试 62 项，E2E 155 项断言。

## 1.2.0 — 2026-12-06

### 新增

- 下载失败时弹出「下载结果」面板，显示成功/失败数量、文件名、失败原因和 URL。
- 失败项支持单条重试、复制链接、在新标签页打开；支持「重试失败项」「复制失败链接」「导出失败清单」和「关闭」。
- 打包下载部分失败时仍保留成功的 ZIP，并在 ZIP 内附带 `下载失败清单.txt`；重试失败项成功后生成 `资源助手-失败重试.zip`。
- Footer 增加「下载失败 N」入口，关闭结果面板后仍可重新打开。
- 失败图片在卡片和列表行中显示红色「失败」标记，下载按钮变为警告色并显示失败原因。
- 失败原因分类：HTTP 403/404/5xx、网络超时、data URL 解码失败、浏览器下载失败或取消、空内容等。
- 单张、批量下载失败也会写入同一份失败清单；新的打包/批量下载或重置会清空失败状态。

### 工程

- 新增 `DownloadResults` 结果面板组件和失败状态管理。
- 新增失败原因分类、失败清单生成、失败导出和重试流程的单元测试。
- E2E 覆盖失败面板、复制/导出失败清单、重试失败项、ZIP 内失败清单、失败标记和成功批量下载后清空失败状态。

## 1.1.0 — 2026-12-06

### 新增

- 底部新增「打包下载」：把当前图片标签页中已勾选的图片打包为 `资源助手-打包下载.zip`。
- 新增「批量下载」：逐个下载已勾选的图片，适合超过打包限制的场景。
- 新增「区分类型」：打包时按扩展名分文件夹，例如 `png/`、`svg/`。
- 图片卡片和列表行新增「下载」按钮，可单独保存一张图片。
- 非图片类型下，打包下载、批量下载和单个下载均置灰，悬浮提示“该类型不支持下载，请复制链接到下载软件或其它下载工具中下载。”
- 图片超过 50 个或总大小超过 500MB 时禁用打包下载，并提示使用批量下载或单个下载。
- 下载 ZIP 仅使用 Store 模式，不压缩已压缩的图片；支持 base64 图片、文件名去重和非法字符清理。

### 工程

- 新增轻量 ZIP writer（CRC32、UTF-8 文件名、分目录），通过 Windows `Expand-Archive` 验证可解压。
- 新增下载/打包单元测试和真实浏览器 E2E（打包 ZIP 内容、区分类型、批量下载、单张下载、禁用提示）。
- 用户脚本新增 `@grant GM_download`，跨域图片优先交给 Tampermonkey 下载，失败时回退到 `GM_xmlhttpRequest` + Blob。

## 1.0.3 — 2026-12-06

### 新增

- 支持嗅探 `data:image/*`、`data:video/*`、`data:audio/*` 内嵌资源，包括 base64 和 URL 编码形式。
- 从 data URL 的 MIME 推断扩展名，并估算解码后的文件大小，可参与扩展名筛选和大小过滤。
- 图片列表可直接预览 base64 内嵌图片，列表与 tooltip 对超长 data URL 使用简短展示，复制时仍复制完整内容。
- 单条 data URL 超过 8MB 会跳过，避免超大内嵌资源拖慢面板。

### 工程

- 新增 `parseDataResourceUrl` 单元测试，覆盖 PNG、SVG、音频、空载荷和非法类型。
- E2E 新增 base64 图片嗅探、扩展名、大小、缩略图和扩展名计数断言。

## 1.0.2 — 2026-11-29

### 修复

- 修复从面板内部按住鼠标拖到遮罩层后，面板被误关闭的问题。现在只有按下和松开都发生在遮罩层上时才会关闭。

### 新增

- 面板右上角增加明确的「重新嗅探」按钮，用于点击网站链接、页面局部更新后立即刷新资源列表。
- 每次打开资源助手面板时都会自动重新嗅探当前页面。
- 新增遮罩层拖拽、遮罩点击关闭、重新嗅探按钮和打开时自动嗅探的端到端测试。

## 1.0.1 — 2026-11-29

### 新增

- 右下角机器人支持拖动：按住即可移动到视口任意位置，松开后自动保存。
- 拖动位置会持久化，窗口缩放时自动限制在可视区域内。
- 「重置」除了清理过滤、勾选和排序，也会把机器人恢复到右下角默认位置。
- 增加拖动与点击的阈值判断，拖动不会误触打开面板。

### 工程

- 新增 `clampFabPosition` 纯函数及单元测试。
- 端到端测试新增机器人拖动、持久化、点击打开和重置位置断言。
- 新增 Greasy Fork Webhook 立即同步：Release 工作流通过带 HMAC 签名的 `release` 事件触发同步，另提供手动 `Sync Greasy Fork` 工作流。

## 1.0.0 — 2026-11-29

首个版本。

### 功能

- 卡通机器人悬浮按钮，点击打开资源助手面板；支持 `Alt+Shift+R` / `Esc` 快捷键和 Tampermonkey 菜单。
- 嗅探图片、视频、音频、链接：DOM、`srcset`、CSS `url(...)`、Open Graph、媒体元素、Resource Timing，并通过 MutationObserver 追踪动态资源。
- URL 过滤（包含 / 正则 / 区分大小写），无效正则提示。
- 扩展名分组与整类勾选，实时显示已选 / 筛选 / 总数。
- 文件大小滑块过滤、隐藏未知大小、GM_xmlhttpRequest 补全大小。
- 图片预览尺寸滑块（80–320px）。
- 全部列表按 URL / 类型 / 大小排序。
- 复制纯链接、Markdown、HTML、JSON；一键重置。
- Shadow DOM 隔离样式，分页渲染与单类上限保护。

### 工程

- Vite + Vue 3 + TypeScript + vite-plugin-monkey。
- 32 项单元测试 + 90+ 项真实浏览器端到端断言。
- GitHub Actions：CI、Release、可选的 Greasyfork 自动发布。
- 中文 README（含英文说明）、Greasyfork Markdown 介绍、MIT 许可证。
