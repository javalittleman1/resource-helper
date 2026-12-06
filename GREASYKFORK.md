# 资源助手 Resource Helper

一个开箱即用的网页资源嗅探工具：点击右下角的小机器人，把当前页面里的**图片、视频、音频、链接**统统找出来，过滤、勾选、排序，然后一键复制。

![资源助手界面](https://raw.githubusercontent.com/javalittleman1/resource-helper/main/docs/screenshot.png)

## 它解决什么问题

做素材收集、竞品分析、网页存档或下载整理时，常常需要在源码、Network 面板和页面之间来回翻找。资源助手把这一步变成一次点击：所有资源按类型归类，支持正则过滤、按扩展名和文件大小筛选，复制结果可以直接粘贴到表格、Markdown 或下载器里。

## 主要功能

- **卡通机器人按钮**：悬浮在网页右下角，点击弹出面板；按住可拖动到视口任意位置，位置自动记忆，重置后恢复右下角。`Alt+Shift+R` 呼出，`Esc` 关闭。
- **自动嗅探**：扫描 `<img>`、`srcset`、CSS 背景图、Open Graph 图片、`<video>` / `<audio>` / `<source>`、页面链接，以及浏览器 Resource Timing 中真实加载过的媒体；页面动态新增的图片也会被继续发现。
- **URL 过滤**：支持「包含」和「正则」两种方式，可切换区分大小写。正则写错会有红色提示，列表不会崩。
- **扩展名看板**：图片 / 视频 / 音频按扩展名分组，每个标签显示筛选后的数量；点击标签即可整类全选或取消，勾选部分时显示如 `3/6`。
- **大小过滤**：拖动滑块按最小文件大小过滤，未知大小的资源可以选择隐藏；「补全信息」会用 HEAD / Range 请求探测缺失的体积和 `Content-Type`。
- **图片缩放预览**：小 / 中 / 大三档滑块，实时调整缩略图尺寸（80–320px）。
- **排序**：所有列表都能按 URL、类型（扩展名）或文件大小升序 / 降序排列。
- **数量统计**：始终显示「已选 / 当前筛选 / 总数」三个数字，过滤和手动勾选都会实时反映。
- **复制与重置**：右下角一键复制（纯链接 / Markdown / HTML / JSON），或重置全部过滤、勾选、排序和预览设置。
- **文件类型识别**：优先使用页面声明的 MIME（如 `<source type="image/webp">`），其次解析 URL 路径、CDN 转换参数和图片代理 URL；「补全信息」可读取服务器 `Content-Type` 解析未知类型。
- **图片下载**：底部「打包下载」生成 `资源助手-打包下载.zip`，或「批量下载」逐张保存已勾选图片；可勾选「区分类型」按扩展名分文件夹，单张图片也可用卡片/行内「下载」。非图片类型会置灰提示改用复制链接。
- **失败处理**：下载失败时弹出结果面板，列出文件名、原因和 URL；支持重试失败项、复制失败链接、导出失败清单和在新标签页打开。部分失败仍会保留成功 ZIP，并附带 `下载失败清单.txt`。
- **样式隔离**：使用 Shadow DOM，不会污染或破坏任何网站自身的样式。

## 使用方法

1. 打开任意网页，点击右下角机器人（或按 `Alt+Shift+R`）。
2. 用顶部标签切换图片 / 视频 / 音频 / 链接。
3. 在搜索框输入 URL 片段；需要复杂匹配时点击「正则」。
4. 点击扩展名标签整类勾选；拖动滑块过滤大小或调整图片预览。
5. 点「URL / 类型 / 大小」表头排序，点右下角「复制 N 条」复制链接。
6. 图片标签页可用「打包下载」或「批量下载」保存已勾选图片；勾选「区分类型」按扩展名分文件夹，超过 200 张或 1GB 时打包置灰。
7. 失败时在「下载结果」中重试失败项、复制失败链接或导出失败清单；关闭后可用 footer 的「下载失败 N」重新打开。
8. 点「重置」回到初始状态。

### 正则示例

- 所有 PNG/JPG：`\.(png|jpe?g)(\?|$)`
- 排除缩略图：`^(?!.*(thumb|small)).*$`
- 只保留 CDN：`^https://cdn\.`
- 以查询参数形式给出的格式：`[?&](format|fm)=webp`

> 复制/下载内容 = 当前分类中「符合过滤条件且已勾选」的资源，顺序与当前排序一致。

## 权限说明

- `GM_setClipboard`：写入剪贴板。
- `GM_xmlhttpRequest` / `@connect *`：补全文件大小时探测体积，以及读取图片字节、跨域下载回退；只请求资源本身的 URL。
- `GM_download`：单张下载和批量下载时优先交给 Tampermonkey 保存。
- `GM_getValue` / `GM_setValue`：记住预览尺寸、排序方式和复制格式。
- `GM_registerMenuCommand`：在 Tampermonkey 菜单中增加「打开资源助手」。

## 已知限制

- 支持 `data:image/*`、`data:video/*`、`data:audio/*` 内嵌资源（base64 或 URL 编码），自动推断扩展名并估算大小；`blob:` 和超过 8MB 的单条 data URL 会跳过。
- 懒加载图片需要滚动到可视区域后才会出现，可点右上角「重新嗅探」重新扫描；打开面板时也会自动重扫。
- 单类资源最多保留 5000 条，单次「补全信息」最多处理 400 条。
- 打包下载上限为 200 张图片或 1GB；跨域 CDN 拒绝请求的图片会显示在失败面板中，可重试或复制链接。批量下载可能需要在浏览器中允许多文件下载，浏览器层面的拦截无法完全检测。
- 跨域资源若没有 Resource Timing 信息且服务器拒绝 HEAD，大小会显示为「未知」。

## 链接

- Greasy Fork 安装页：<https://greasyfork.org/scripts/608091>
- 源码与问题反馈：<https://github.com/javalittleman1/resource-helper>
- 最新版本：<https://github.com/javalittleman1/resource-helper/releases>
- English README：<https://github.com/javalittleman1/resource-helper/blob/main/README.en.md>

> 从 Greasy Fork 安装后，脚本元数据包含固定的更新地址，Tampermonkey 可在「检查更新」中升级。若此前从 GitHub 带版本号的 Release 链接安装，需要从 Greasy Fork 或 `releases/latest/download/resource-helper.user.js` 重装一次才能接收后续更新。
- 许可证：MIT

## English

**Resource Helper** sniffs images, videos, audio and links on any web page. Open the panel with the floating robot button, filter URLs by substring or regex, filter by size, toggle whole extensions, sort by URL / type / size, scale image previews, and copy the selected links as plain text, Markdown, HTML or JSON. All processing happens locally in your browser.

Source and releases: <https://github.com/javalittleman1/resource-helper>
