# Changelog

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
