# 资源助手 Resource Helper

[![CI](https://github.com/javalittleman1/resource-helper/actions/workflows/ci.yml/badge.svg)](https://github.com/javalittleman1/resource-helper/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/javalittleman1/resource-helper)](https://github.com/javalittleman1/resource-helper/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

> 一个 Tampermonkey 用户脚本：点击页面右下角的卡通机器人，嗅探当前网页里的图片、视频、音频和链接，然后过滤、勾选、排序并一键复制。

![资源助手界面](docs/screenshot.png)

## 功能特性

- **卡通机器人按钮**：右下角悬浮机器人图标，点击弹出资源助手面板；支持 `Alt+Shift+R` 快捷呼出、`Esc` 关闭。
- **四类资源嗅探**：自动扫描 DOM、`srcset`、CSS `url(...)`、Open Graph 图片、`<video>` / `<audio>` / `<source>`、链接，以及浏览器的 Resource Timing 网络记录；动态新增的图片也会被自动发现。
- **URL 过滤**：支持「包含字符」和「正则表达式」两种模式，可切换大小写敏感；正则写错时会显示错误提示且不会破坏列表。
- **扩展名筛选与勾选**：图片、视频、音频按扩展名分组显示数量；点击扩展名即可全选/取消该类型的全部资源，并实时显示「已选 / 当前筛选 / 总数」。
- **文件大小过滤**：滑块设置最小文件大小；未知大小的资源可一键隐藏，也可点击「补全大小」，通过 Tampermonkey 的 `GM_xmlhttpRequest` 探测资源体积（HEAD / Range GET）。
- **图片预览缩放**：图片列表支持小 / 中 / 大预览尺寸滑块（80–320px），设置会记住。
- **全列表排序**：所有资源列表都能按 URL、类型（扩展名）、文件大小升序 / 降序排列，未知大小始终排在最后。
- **批量复制**：右下角「复制」按钮复制当前分类中已勾选且符合过滤条件的链接，支持纯链接、Markdown、HTML、JSON 四种格式；也可单独复制某一条。
- **一键重置**：清空过滤、大小限制、扩展名勾选、手动勾选、排序和预览尺寸，恢复初始状态。
- **性能友好**：列表分页渲染（每次 120 条），单类上限 5000 条；面板使用 Shadow DOM 隔离页面样式，不污染宿主页面。

## 安装

### 方式一：GitHub Release

1. 安装 [Tampermonkey](https://www.tampermonkey.net/)（或 Violentmonkey）。
2. 打开 [最新 Release](https://github.com/javalittleman1/resource-helper/releases/latest)。
3. 下载 `resource-helper.user.js`，拖入浏览器或点击 Tampermonkey 的「安装」。
4. 任意网页右下角出现机器人按钮即安装成功。

### 方式二：Greasy Fork

在 [Greasy Fork](https://greasyfork.org/) 搜索「资源助手 Resource Helper」并安装。脚本介绍使用 Markdown 编写，内容见 [GREASYKFORK.md](GREASYKFORK.md)。

### 方式三：本地构建

```bash
pnpm install
pnpm build
# 产物：dist/resource-helper.user.js，拖入 Tampermonkey 即可
```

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
8. 点击面板右上角 `⟳` 可重新嗅探当前页面。

> 复制范围说明：复制的是「当前标签页 + 符合当前 URL/大小过滤 + 已勾选」的资源，顺序与当前排序一致。

### 正则示例

| 目标 | 正则 |
| --- | --- |
| 所有 PNG/JPG | `\.(png|jpe?g)(\?|$)` |
| 排除缩略图 | `^(?!.*(thumb|small)).*$` |
| 只保留 CDN | `^https://cdn\.` |
| 以查询参数形式给出的格式 | `[?&](format|fm)=webp` |

### 关于「补全大小」

浏览器 Resource Timing 只能拿到已加载资源的大小。对于尚未加载或跨域资源，点击「补全大小」会通过 `GM_xmlhttpRequest` 发送 `HEAD` 请求；若服务器不支持 `HEAD`，再回退到 `Range: bytes=0-0` 的 `GET` 请求解析 `Content-Range`。该功能：

- 仅在安装了 Tampermonkey 等支持 `GM_xmlhttpRequest` 的环境可用；
- 一次最多处理 400 条，并发 4；
- 只请求资源本身的 URL，不会把数据发送到任何第三方服务器；
- 服务器拒绝 `HEAD` / Range 或返回不透明响应时，大小会保持「未知」。

## 权限说明

| 权限 | 用途 |
| --- | --- |
| `GM_setClipboard` | 把勾选的链接写入剪贴板 |
| `GM_xmlhttpRequest` + `@connect *` | 「补全大小」时探测资源体积（仅在用户点击后触发） |
| `GM_getValue` / `GM_setValue` | 记住预览尺寸、排序和复制格式 |
| `GM_registerMenuCommand` | 在 Tampermonkey 菜单里增加「打开资源助手」 |
| `@match *://*/*`、`@noframes` | 在普通网页中使用；不进入 iframe，避免重复注入 |

## 已知限制

- 不处理 `data:`、`blob:` 资源（避免把超长 Base64 塞进列表）。
- 页面通过 WebSocket / WebRTC 传输的媒体不会被嗅探。
- 懒加载图片需滚动后才会被发现；可点击刷新按钮手动重扫。
- 单页应用切换路由后建议点击 `⟳`，或等待 MutationObserver 自动发现。
- 文件大小优先使用浏览器 Resource Timing 的 `decodedBodySize`；跨域且无 `Timing-Allow-Origin` 时可能未知。
- 单类资源最多保留 5000 条，超出时面板会提示「已达单类上限」。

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
  store/useResourceStore.ts # 响应式状态、选择模型、复制/重置/补全大小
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

#### Greasy Fork 自动发布（可选）

仓库内置 `scripts/publish-greasyfork.mjs` 和 `.github/workflows/greasyfork.yml`：

1. 登录 Greasy Fork，在浏览器开发者工具的任意请求头中复制完整 `Cookie`。
2. 在 GitHub 仓库 Secrets 中新增：
   - `GREASYFORK_COOKIE`（必填）
   - `GREASYFORK_SCRIPT_ID`（首次发布后填写；不填会创建新脚本）
3. 发布 Release 后，工作流会调用 Greasyfork 的表单接口上传新版本，并用 [GREASYKFORK.md](GREASYKFORK.md) 更新 Markdown 介绍。

> Cookie 等同于账号登录凭证，请只保存在仓库 Secrets 中，不要提交到代码或日志。若未配置 Secret，工作流会打印提示并跳过上传。

也可以本地手动发布：

```bash
pnpm build
GREASYFORK_COOKIE="..." GREASYFORK_SCRIPT_ID=123456 pnpm publish:greasyfork
```

## English

**Resource Helper** is a Tampermonkey userscript that sniffs images, videos, audio files and links on any web page. Click the cartoon robot in the bottom-right corner to open a Shadow-DOM panel where you can:

- filter URLs by substring or regular expression (case-sensitive toggle included);
- filter by file size and hide resources with an unknown size;
- inspect per-extension counts and toggle a whole extension on/off;
- scale image previews from small to large;
- sort every list by URL, type/extension or file size;
- see selected / filtered / total counts at all times;
- copy selected links as plain text, Markdown, HTML or JSON;
- reset filters, selections, sorting and preview size in one click.

It also discovers dynamically added resources through a `MutationObserver`, reads real network sizes from Resource Timing, and can optionally resolve missing sizes through `GM_xmlhttpRequest` (HEAD with a ranged GET fallback).

### Install

- Download `resource-helper.user.js` from the [latest release](https://github.com/javalittleman1/resource-helper/releases/latest) and open it with Tampermonkey.
- Or build locally: `pnpm install && pnpm build`.

### Development

```bash
pnpm install
pnpm test            # unit tests
pnpm build
pnpm test:e2e        # headless Chrome end-to-end tests
```

Set `CHROME_PATH` if Chrome/Chromium is not in a standard location.

### Permissions

`GM_setClipboard` is used for copying, `GM_xmlhttpRequest` (with `@connect *`) only for the optional size resolution, `GM_getValue` / `GM_setValue` persist preferences, and `GM_registerMenuCommand` adds a menu shortcut. No data is sent to any third-party server.

## License

[MIT](LICENSE) © 2026 javalittleman1
