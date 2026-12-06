# Resource Helper

[简体中文](README.md) | [English](README.en.md)

[![CI](https://github.com/javalittleman1/resource-helper/actions/workflows/ci.yml/badge.svg)](https://github.com/javalittleman1/resource-helper/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/javalittleman1/resource-helper)](https://github.com/javalittleman1/resource-helper/releases)
[![Greasy Fork](https://img.shields.io/badge/Greasy%20Fork-install-1f8a70)](https://greasyfork.org/scripts/608091)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

> A Tampermonkey userscript that sniffs images, videos, audio files and links on any web page. Click the cartoon robot in the bottom-right corner to open a Shadow-DOM panel, filter and select resources, then copy them in one click.

![Resource Helper panel](docs/screenshot.png)

## Features

- **Cartoon robot button** — a floating robot in the bottom-right corner opens the panel. Use `Alt+Shift+R` to toggle it, `Esc` to close, or the Tampermonkey menu command.
- **Draggable position** — drag the robot anywhere in the viewport; the position is saved automatically, clamped when the window is resized, and restored to the bottom-right corner by **Reset**.
- **Four resource types** — images, videos, audio and links are discovered from the DOM, `srcset`, CSS `url(...)`, Open Graph images, `<video>` / `<audio>` / `<source>` elements, browser Resource Timing entries, and dynamically added nodes via `MutationObserver`. Embedded `data:image/*`, `data:video/*` and `data:audio/*` resources (base64 or URL-encoded) are also supported.
- **URL filtering** — substring or regular expression matching, with a case-sensitive toggle and a readable error when the regex is invalid.
- **Extension board** — image, video and audio resources are grouped by extension. Each chip shows the filtered count; clicking it selects or deselects every resource of that extension. Partial selection is shown as `3/6`.
- **File size filter** — choose a minimum size with a slider, optionally hide resources with an unknown size, and resolve missing sizes and `Content-Type` metadata with `GM_xmlhttpRequest` (HEAD, with a headers-only ranged GET fallback).
- **Type detection** — declared MIME types (such as `<source type="image/webp">` and data URLs) take precedence, followed by URL paths, extensions, CDN transformation parameters and image proxy URLs. Anything still unknown can be resolved by **Complete info**, which reads the server's `Content-Type`.
- **Scalable image previews** — small / medium / large thumbnail sizes from 80 to 320 px; the choice is remembered.
- **Sortable lists** — every list can be sorted by URL, type/extension or file size in ascending or descending order. Unknown sizes always stay at the end.
- **Selection counters** — selected, currently filtered and total counts are always visible and update with both filtering and manual selection.
- **Copy and reset** — copy selected links as plain text, Markdown, HTML or JSON; reset filters, selections, sorting and preview size in one click.
- **Image downloads** — **Package download** and **Batch download** at the bottom both use the selected images. Enable **Separate types** to create per-extension folders in the ZIP. Image cards and table rows also have an individual **Download** button. Non-image tabs disable these controls and explain that links should be copied to a download manager instead.
- **Failure handling** — if any download fails, a **Download results** panel lists the filename, reason and URL. You can retry failed items, copy failed links, export a failure list, or open an item in a new tab. A partially failed package still produces a ZIP with a `下载失败清单.txt` report.
- **Automatic and manual rescan** — opening the panel always re-scans the page; the **Rescan** button in the header refreshes the list immediately after a site updates content in place.
- **Safe integration** — the panel lives in a Shadow DOM, so host page styles never leak in or out. Rendering is paginated at 120 items per page, with a 5000-item cap per type.

## Installation

### Greasy Fork (recommended, supports auto-update)

Open [Resource Helper on Greasy Fork](https://greasyfork.org/scripts/608091) and click "Install this script".

### GitHub Release stable link

1. Install [Tampermonkey](https://www.tampermonkey.net/) or Violentmonkey.
2. Open the stable install link: [`releases/latest/download/resource-helper.user.js`](https://github.com/javalittleman1/resource-helper/releases/latest/download/resource-helper.user.js).
3. Confirm the installation in Tampermonkey.

> Do not install from a versioned URL such as `releases/download/v1.x.x/...`. That URL always serves that old version, so Tampermonkey will keep checking the old version and never upgrade.

### Build from source

```bash
pnpm install
pnpm build
# dist/resource-helper.user.js
```

> A local-file install does not auto-update; drag the new build in again.

### Updating

The script metadata includes fixed `@updateURL` / `@downloadURL` entries pointing to Greasy Fork's stable URLs. Tampermonkey checks for updates on its normal schedule; you can also use **Check for updates** in Tampermonkey or the **Update** action on the script's details page.

If you previously installed from a versioned GitHub Release URL, that old install has no update URL. Reinstall once from Greasy Fork or the stable link above; automatic updates will work afterwards.

## Usage

1. Open any web page and click the robot button, or press `Alt+Shift+R`.
2. Switch between **Images / Videos / Audio / Links** at the top. The number next to each tab is the total sniffed count for that type.
3. Type a URL fragment in the search box, or switch to **Regex** mode:
   - Contains: `images/`, `logo`
   - Regex: `\.(png|jpe?g)(\?|$)`, `^https://cdn\.example\.com/`
4. Click an extension chip (for example `JPG 6`) to toggle every resource of that extension. Partial selection shows values such as `3/6`.
5. Drag the **File size** slider to filter by minimum size, or the **Preview size** slider to scale image thumbnails.
6. Click the **URL / Type / Size** sort buttons to change the order and direction.
7. Choose a copy format at the bottom right and click **Copy N items**; click **Reset** to restore everything.
8. Click **Rescan** in the panel header to re-scan immediately; opening the panel also triggers a fresh scan automatically.
9. On the Images tab, use **Package download** to create `资源助手-打包下载.zip`, or **Batch download** to save the selected images one by one. **Separate types** groups ZIP entries into extension folders. Use the card or row **Download** button for a single image. Package download is disabled above 200 images or 1 GB; use batch or individual downloads instead.
10. If some downloads fail, the **Download results** panel opens. Retry failed items (package retry creates `资源助手-失败重试.zip`), copy failed links, export a failure list, or open an item in a new tab. After closing, use the **下载失败 N** footer chip to reopen it. Failed images are marked **失败** in the list.

> Copy and download scope: resources in the active tab that match the current URL/size filters and are selected, in the current sort order.

### Regex examples

- PNG/JPG only: `\.(png|jpe?g)(\?|$)`
- Skip thumbnails: `^(?!.*(thumb|small)).*$`
- CDN only: `^https://cdn\.`
- Format supplied as a query parameter: `[?&](format|fm)=webp`

### About metadata completion

Resource Timing only reports resources that the browser has already loaded, and it does not expose response headers. For lazy, cross-origin or unknown-type resources, **Complete info** sends a `HEAD` request via `GM_xmlhttpRequest`. If the server does not support `HEAD`, it sends a ranged `GET` request and aborts as soon as the response headers arrive, reading `Content-Range` and `Content-Type`. The feature:

- only runs after a user click and never sends data to third parties;
- is only available when the userscript manager supports `GM_xmlhttpRequest`;
- processes at most 400 resources per run with a concurrency of 4;
- resolves both unknown sizes and unknown types;
- updates the type to WEBP for `Content-Type: image/webp` responses;
- leaves the value unknown when the server refuses the request or returns an opaque response.

## Permissions

| Permission | Purpose |
| --- | --- |
| `GM_setClipboard` | Copy selected links to the clipboard |
| `GM_xmlhttpRequest` + `@connect *` | Resolve sizes, read image bytes and fall back for cross-origin downloads |
| `GM_download` | Save single and batch image downloads through Tampermonkey |
| `GM_getValue` / `GM_setValue` | Remember preview size, sorting, copy format and the **Separate types** setting |
| `GM_registerMenuCommand` | Add an "Open Resource Helper" menu entry |
| `@match *://*/*`, `@noframes` | Run on regular pages without injecting into every iframe |

## Known limitations

- Embedded `data:image/*`, `data:video/*` and `data:audio/*` resources are supported (base64 or URL-encoded); their extension comes from the MIME type and their size is estimated from the decoded payload. `blob:` URLs and single data URLs above 8 MB are skipped.
- Media delivered over WebSocket or WebRTC is not discovered.
- Lazy-loaded images appear after scrolling; use the **Rescan** button to refresh.
- Resource sizes depend on `decodedBodySize`; cross-origin resources without `Timing-Allow-Origin` may remain unknown.
- Each type keeps at most 5000 items; the panel shows a notice when the limit is reached.
- Package download is limited to 200 images or 1 GB. Cross-origin images that the server rejects are skipped and shown with a reason in the failure panel.
- Batch download triggers several browser downloads in a row; the browser may ask you to allow multiple downloads. The script cannot always detect browser-level blocking, and the failure panel notes this.
- Failure state is cleared by the next package/batch download or **Reset**. A failed single download is added to the current failure list.

## Development

Requires Node.js ≥ 22.18 and pnpm 10.

```bash
pnpm install       # install dependencies
pnpm dev           # Vite development server
pnpm build         # type-check and build dist/resource-helper.user.js
pnpm test          # unit tests
pnpm test:e2e      # real headless Chrome/Edge end-to-end tests
pnpm test:all      # build + unit + e2e
pnpm screenshot    # regenerate docs/screenshot.png
```

The end-to-end suite starts a local HTTP fixture server, launches headless Chrome or Edge, loads the real userscript, and checks more than 100 UI behaviours: filtering, regex errors, the size slider, extension toggles, sorting, copying, reset, keyboard shortcuts and dynamic resources. Set `CHROME_PATH` when the browser is not in a standard location.

### Project layout

```text
src/
  main.ts                   # mount the Shadow DOM app, expose window.ResourceHelper
  App.vue                   # panel layout, filters, sliders, tabs, footer actions
  components/               # robot icon, resource list, extension chips, range slider
  core/                     # pure URL/extension classification, filtering, sorting, sniffing
  store/useResourceStore.ts # reactive state, selection model, copy/reset/metadata completion
  style.css                 # panel styles, injected inline into the Shadow DOM
tests/
  unit/                     # pure-function unit tests
  e2e/                      # headless browser tests and fixtures
scripts/                    # version check, Greasy Fork publisher, screenshot
```

### Release workflow

1. Update the version in `package.json` and `src/version.ts` (a unit test keeps them in sync).
2. Commit and push a tag:

   ```bash
   git tag v1.0.0
   git push origin main --tags
   ```

3. `.github/workflows/release.yml` builds and tests the script, then uploads `resource-helper.user.js` to the GitHub Release.
4. `.github/workflows/ci.yml` runs unit and browser tests on every push and pull request.

#### Greasy Fork immediate sync

Published script: <https://greasyfork.org/scripts/608091>

After a GitHub Release is created, the `sync` job in `release.yml` calls `scripts/greasyfork-sync.mjs`. That script signs a GitHub `release` event with HMAC and posts it to the Greasy Fork webhook. Greasy Fork fetches `resource-helper.user.js` from the Release and updates the script immediately — no waiting for the daily check.

Configure these repository secrets:

- `GREASYFORK_WEBHOOK_URL` — the Payload URL shown on Greasy Fork's "Set up webhook" page;
- `GREASYFORK_WEBHOOK_SECRET` — the Secret Token generated on that page.

You can also run the **Sync Greasy Fork** workflow manually with an existing tag (for example `v1.0.1`). The code sync identifier is still the GitHub Release `latest` asset; the Markdown description is refreshed by Greasy Fork's additional-info sync from `GREASYKFORK.md` once a day.

`.github/workflows/greasyfork.yml` and `scripts/publish-greasyfork.mjs` remain as a cookie-based fallback:

1. Copy the `Cookie` request header from a signed-in Greasy Fork session.
2. Add `GREASYFORK_COOKIE` and `GREASYFORK_SCRIPT_ID` (this script uses `608091`) as repository secrets.
3. Trigger the workflow manually, or run `pnpm publish:greasyfork` locally.

The cookie is a login credential — keep it only in repository secrets and never commit it.

## License

[MIT](LICENSE) © 2026 javalittleman1
