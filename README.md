# 资源助手

[简体中文](README.md) | [English](README.en.md)

[![CI](https://github.com/javalittleman1/resource-helper/actions/workflows/ci.yml/badge.svg)](https://github.com/javalittleman1/resource-helper/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/javalittleman1/resource-helper)](https://github.com/javalittleman1/resource-helper/releases)
[![Greasy Fork](https://img.shields.io/badge/Greasy%20Fork-安装-1f8a70)](https://greasyfork.org/scripts/608091)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

> 一个 Tampermonkey 用户脚本：点击页面右下角的卡通机器人，嗅探当前网页里的图片、视频、音频和链接，然后过滤、勾选、排序并一键复制。

![资源助手界面](docs/screenshot.png)

## 功能特性

- **卡通机器人按钮**：右下角悬浮机器人图标，点击弹出资源助手面板；支持 `Alt+Shift+R` 快捷呼出、`Esc` 关闭。
- **可拖动位置**：按住机器人可拖到视口任意位置，松开后自动保存，窗口缩放时自动限制在可视区域内；「重置」会恢复右下角默认位置。
- **四类资源嗅探**：自动扫描 DOM、`srcset`、CSS `url(...)`、Open Graph 图片、`<video>` / `<audio>` / `<source>`、链接，以及浏览器的 Resource Timing 网络记录；支持 `data:image/*`、`data:video/*`、`data:audio/*` 形式的 base64 / URL 编码内嵌资源，动态新增的图片也会被自动发现。
- **URL 过滤**：支持「包含字符」和「正则表达式」两种模式，可切换大小写敏感；正则写错时会显示错误提示且不会破坏列表。
- **扩展名筛选与勾选**：图片、视频、音频按扩展名分组显示数量；点击扩展名即可全选/取消该类型的全部资源，并实时显示「已选 / 当前筛选 / 总数」。
- **文件大小过滤**：滑块设置最小文件大小；未知大小的资源可一键隐藏，也可点击「补全信息」，通过 Tampermonkey 的 `GM_xmlhttpRequest` 探测资源体积和 `Content-Type`（HEAD / Range GET）。
- **图片预览缩放**：图片列表支持小 / 中 / 大预览尺寸滑块（80–320px），设置会记住。
- **全列表排序**：所有资源列表都能按 URL、类型（扩展名）、文件大小升序 / 降序排列，未知大小始终排在最后。
- **批量复制**：右下角「复制」按钮复制当前分类中已勾选且符合过滤条件的链接，支持纯链接、Markdown、HTML、JSON 四种格式；也可单独复制某一条。
- **图片下载**：底部提供「打包下载」「批量下载」，均作用于已勾选的图片；可勾选「区分类型」按扩展名分文件夹。图片卡片和列表行另有单张「下载」。非图片类型会置灰并提示改用复制链接。
- **下载失败处理**：有失败项时弹出「下载结果」面板，列出文件名、失败原因和 URL；可重试失败项、复制失败链接、导出失败清单或在新标签页打开。部分失败时仍保留成功 ZIP，并在 ZIP 内附带 `下载失败清单.txt`。
- **一键重置**：清空过滤、大小限制、扩展名勾选、手动勾选、排序和预览尺寸，恢复初始状态。
- **自动/手动重新嗅探**：每次打开面板都会重新扫描当前页面；面板右上角也提供「重新嗅探」按钮，点击网站链接发生局部更新后可立即刷新列表。
- **文件类型识别**：优先使用页面声明的 MIME（如 `<source type="image/webp">`、data URL），其次解析 URL 路径、扩展名、CDN 转换参数和图片代理 URL；仍未识别的可点击「补全信息」读取服务器 `Content-Type`。
- **性能友好**：列表分页渲染（每次 120 条），单类上限 5000 条；面板使用 Shadow DOM 隔离页面样式，不污染宿主页面。

## 安装

### 方式一：Greasy Fork（推荐，支持自动更新）

打开 [资源助手 Resource Helper](https://greasyfork.org/scripts/608091)，点击「安装此脚本」。脚本介绍使用 Markdown 编写，内容见 [GREASYKFORK.md](GREASYKFORK.md)。

### 方式二：GitHub Release 稳定链接

1. 安装 [Tampermonkey](https://www.tampermonkey.net/)（或 Violentmonkey）。
2. 打开稳定安装链接：[`releases/latest/download/resource-helper.user.js`](https://github.com/javalittleman1/resource-helper/releases/latest/download/resource-helper.user.js)。
3. 在 Tampermonkey 中确认安装。
4. 任意网页右下角出现机器人按钮即安装成功。

> 不要使用 `releases/download/v1.x.x/...` 这种带版本号的链接安装。该链接永远指向那个旧版本，Tampermonkey 检查更新时也会一直检查旧版本，因而不会升级。

### 方式三：本地构建

```bash
pnpm install
pnpm build
# 产物：dist/resource-helper.user.js，拖入 Tampermonkey 即可
```

> 本地文件安装不会自动更新，需要重新拖入新构建产物。

### 如何更新

脚本元数据已包含固定的 `@updateURL` / `@downloadURL`，指向 Greasy Fork 的稳定地址。Tampermonkey 会按自身设置定期检查更新，也可以在 Tampermonkey 管理面板中点击「检查更新」或脚本详情里的「更新」。

如果之前是从某个 GitHub Release 的**带版本号链接**安装的，旧安装里没有更新地址，需要从 Greasy Fork 或上面的稳定链接**重新安装一次**；之后就能正常自动更新。

## 使用说明

1. 打开任意网页，点击右下角机器人按钮（或按 `Alt+Shift+R`）。
2. 顶部标签切换 **图片 / 视频 / 音频 / 链接**，标签右侧数字是该分类的嗅探总数。
3. 在搜索框输入 URL 片段，或切换到「正则」模式：
   - 包含：`images/`、`logo`
   - 正则：`\.(png|jpe?g)(\?|$)`、`^https://cdn\.example\.com/`
4. 点击扩展名标签（如 `JPG 6`）可整类勾选 / 取消；标签上的数字在过滤后显示「已选/当前」，未勾选满时会显示如 `3/6`。
5. 拖动「文件大小」滑块按最小体积过滤，拖动「预览尺寸」调整图片缩略图大小。
6. 点击「URL / 类型 / 大小」表头按钮切换排序方向。
7. 右下角选择复制格式并点击「复制 N 条」；点击「重置」恢复全部操作。
8. 点击面板右上角的「重新嗅探」按钮可立即重扫当前页面；每次打开面板时也会自动重新嗅探。
9. 在图片标签页中，可用底部「打包下载」生成 `资源助手-打包下载.zip`，或用「批量下载」逐张保存；勾选「区分类型」后 ZIP 内按扩展名分文件夹。卡片或列表行的「下载」可单独保存一张图片。超过 200 张或总大小超过 1GB 时「打包下载」会置灰，请使用「批量下载」或单张下载。
10. 如果部分下载失败，会弹出「下载结果」面板。可重试失败项（打包下载会生成 `资源助手-失败重试.zip`）、复制失败链接、导出失败清单或在新标签页打开；关闭后仍可通过 footer 的「下载失败 N」重新打开。失败图片在列表中会显示红色「失败」标记。

> 复制范围说明：复制的是「当前标签页 + 符合当前 URL/大小过滤 + 已勾选」的资源，顺序与当前排序一致。打包下载和批量下载使用相同的勾选范围。

### 正则示例

- 所有 PNG/JPG：`\.(png|jpe?g)(\?|$)`
- 排除缩略图：`^(?!.*(thumb|small)).*$`
- 只保留 CDN：`^https://cdn\.`
- 以查询参数形式给出的格式：`[?&](format|fm)=webp`

### 关于「补全信息」

浏览器 Resource Timing 只能拿到已加载资源的大小，也不会暴露响应头。对于尚未加载、跨域或类型未知的资源，点击「补全信息」会通过 `GM_xmlhttpRequest` 发送 `HEAD` 请求；若服务器不支持 `HEAD`，再回退到 `Range: bytes=0-0` 的 `GET` 请求解析 `Content-Range` 和 `Content-Type`。该功能：

- 仅在用户点击后触发，不会自动向第三方服务器发请求；
- 仅在安装了 Tampermonkey 等支持 `GM_xmlhttpRequest` 的环境可用；
- 一次最多处理 400 条，并发 4；
- 能同时补全未知大小和未知类型；
- 对 `Content-Type: image/webp` 等响应会把类型更新为 WEBP；
- 服务器拒绝请求或返回不透明响应时，大小/类型会保持「未知」。

## 权限说明

| 权限 | 用途 |
| --- | --- |
| `GM_setClipboard` | 把勾选的链接写入剪贴板 |
| `GM_xmlhttpRequest` + `@connect *` | 补全文件大小、查询图片字节、交叉域下载回退 |
| `GM_download` | 单张下载和批量下载时优先交给 Tampermonkey 保存 |
| `GM_getValue` / `GM_setValue` | 记住预览尺寸、排序、复制格式和「区分类型」状态 |
| `GM_registerMenuCommand` | 在 Tampermonkey 菜单里增加「打开资源助手」 |
| `@match *://*/*`、`@noframes` | 在普通网页中使用；不进入 iframe，避免重复注入 |

## 已知限制

- 支持 `data:image/*`、`data:video/*`、`data:audio/*` 内嵌资源（base64 或 URL 编码），会从 MIME 推断扩展名并估算解码后大小；`blob:` 和超过 8MB 的单条 data URL 会被跳过。
- 页面通过 WebSocket / WebRTC 传输的媒体不会被嗅探。
- 懒加载图片需滚动后才会被发现；可点击「重新嗅探」按钮手动重扫。
- 单页应用切换路由后建议点击「重新嗅探」，或等待 MutationObserver 自动发现。
- 文件大小优先使用浏览器 Resource Timing 的 `decodedBodySize`；跨域且无 `Timing-Allow-Origin` 时可能未知。
- 单类资源最多保留 5000 条，超出时面板会提示「已达单类上限」。
- 打包下载上限为 200 张图片或 1GB；超过后请使用批量下载或单张下载。跨域 CDN 拒绝请求的图片会被跳过并在失败面板中显示原因。
- 批量下载会连续触发多个浏览器下载，首次可能需要在浏览器中允许“下载多个文件”。浏览器拦截多文件下载时脚本无法完全检测，失败面板会提示这一点。
- 失败状态会在下一次打包/批量下载或点击「重置」时清空；单张下载失败会加入当前失败清单。

## 开发

要求 Node.js ≥ 22.18、pnpm 10。

```bash
pnpm install       # 安装依赖
pnpm dev           # Vite 开发（需配合 Tampermonkey 本地开发模式）
pnpm build         # 类型检查 + 构建 dist/resource-helper.user.js
pnpm test          # 单元测试（Node 内置 test runner）
pnpm test:e2e      # 真实 Chrome/Edge 端到端测试（需先 build）
pnpm test:all      # build + 单元测试 + 端到端测试
pnpm screenshot    # 重新生成 docs/screenshot.png（需先 build）
```

端到端测试会自动启动本地 HTTP 服务和无头 Chrome/Chromium，加载真实用户脚本并断言 90+ 项 UI 行为（过滤、正则、大小滑块、扩展名勾选、排序、复制、重置、快捷键、动态资源等）。若浏览器不在默认路径，可设置 `CHROME_PATH`。

### 目录结构

```text
src/
  main.ts                 # 注入 Shadow DOM、挂载 Vue、暴露 window.ResourceHelper
  App.vue                 # 面板布局、过滤/滑块/标签页/底部操作
  components/             # 机器人图标、列表、扩展名标签、滑块
  core/                   # URL/扩展名分类、过滤、排序、嗅探、剪贴板、大小探测（纯逻辑）
  store/useResourceStore.ts # 响应式状态、选择模型、复制/重置/补全信息
  style.css               # 面板样式（按 ?inline 注入 Shadow DOM）
tests/
  unit/                   # 纯函数单元测试
  e2e/                    # 无头浏览器端到端测试与 fixture
scripts/                  # 版本检查、Greasyfork 发布、截图
```

### 发布流程

1. 修改 `package.json` 和 `src/version.ts` 中的版本号（单元测试会校验两者一致）。
2. 提交并打标签：

   ```bash
   git tag v1.0.0
   git push origin main --tags
   ```

3. `.github/workflows/release.yml` 会构建、跑测试，并把 `resource-helper.user.js` 上传到 GitHub Release。
4. `.github/workflows/ci.yml` 在每次 push / PR 时运行单元测试和无头浏览器测试。

#### Greasy Fork 立即同步

已发布脚本：<https://greasyfork.org/scripts/608091>

发布 Release 后，`release.yml` 的 `sync` job 会立即调用 `scripts/greasyfork-sync.mjs`，向 Greasy Fork 的 GitHub Webhook 发送一个带 HMAC 签名的 `release` 事件。Greasy Fork 收到后立刻拉取 Release 中的 `resource-helper.user.js` 并更新脚本，通常几秒内完成，不需要等待每日自动检查。

需要在仓库 Secrets 中配置：

- `GREASYFORK_WEBHOOK_URL`：Greasy Fork「设置 webhook」页面给出的 Payload URL；
- `GREASYFORK_WEBHOOK_SECRET`：该页面生成/显示的 Secret Token。

也可以手动在 Actions 中运行 **Sync Greasy Fork** 工作流，填入已存在的 tag（如 `v1.0.1`）来补同步。Webhook 的代码同步标识仍是 GitHub Release 的 `latest` 安装包；Markdown 介绍则通过 Greasy Fork 的附加信息同步每天从 `GREASYKFORK.md` 更新。

作为备用，仓库仍保留 `scripts/publish-greasyfork.mjs` 和 `.github/workflows/greasyfork.yml`，可通过 Cookie 直接上传：

1. 登录 Greasy Fork，在浏览器开发者工具的任意请求头中复制完整 `Cookie`。
2. 在 GitHub 仓库 Secrets 中新增：
   - `GREASYFORK_COOKIE`（必填）
   - `GREASYFORK_SCRIPT_ID`（本脚本为 `608091`）
3. 手动触发该工作流，或用 `pnpm publish:greasyfork` 本地发布。

> Cookie 等同于账号登录凭证，请只保存在仓库 Secrets 中，不要提交到代码或日志。若未配置 Webhook 或 Cookie Secret，对应步骤会打印提示并跳过。

## License

[MIT](LICENSE) © 2026 javalittleman1
