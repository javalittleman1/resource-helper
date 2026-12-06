(async function () {
  'use strict';

  const results = { checks: [], errors: [], consoleErrors: [] };
  const nativeConsoleError = console.error.bind(console);
  console.error = function (...args) {
    results.consoleErrors.push(args.map(String).join(' '));
    nativeConsoleError(...args);
  };

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  async function waitUntil(fn, label, timeout = 10000) {
    const start = performance.now();
    for (;;) {
      let value = false;
      try {
        value = fn();
      } catch {
        value = false;
      }
      if (value) return true;
      if (performance.now() - start > timeout) throw new Error(`Timed out waiting for ${label}`);
      await sleep(40);
    }
  }

  function shadowRoot() {
    const host = document.getElementById('resource-helper-host');
    return host ? host.shadowRoot : null;
  }

  function $(selector) {
    const root = shadowRoot();
    const element = root ? root.querySelector(selector) : null;
    if (!element) throw new Error(`Missing element: ${selector}`);
    return element;
  }

  function $$(selector) {
    const root = shadowRoot();
    return root ? Array.from(root.querySelectorAll(selector)) : [];
  }

  function text(selector) {
    return ($(selector).textContent || '').trim();
  }

  function digits(value) {
    const parsed = Number(String(value).replace(/[^0-9]/g, ''));
    return Number.isFinite(parsed) ? parsed : 0;
  }

  function tabCount(kind) {
    return digits(text(`[data-tab-count="${kind}"]`));
  }

  function stat(name) {
    return digits(text(`[data-${name}-count]`));
  }

  function check(name, condition, detail) {
    results.checks.push({
      name,
      pass: Boolean(condition),
      detail: detail === undefined ? null : detail,
    });
  }

  function equal(name, actual, expected) {
    check(name, Object.is(actual, expected), { actual, expected });
  }

  function includes(name, haystack, needle) {
    check(name, String(haystack).includes(needle), {
      haystack: String(haystack).slice(0, 240),
      needle,
    });
  }

  async function click(element) {
    element.click();
    await sleep(80);
  }

  function setInput(element, value) {
    element.value = value;
    element.dispatchEvent(new Event('input', { bubbles: true }));
  }

  function setSelect(element, value) {
    element.value = value;
    element.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function rangeByLabel(label) {
    const wrapper = $$('.rh-slider').find((element) =>
      (element.textContent || '').includes(label),
    );
    if (!wrapper) throw new Error(`Slider not found: ${label}`);
    return wrapper.querySelector('input');
  }

  async function setRange(label, value) {
    const input = rangeByLabel(label);
    input.value = String(value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await sleep(90);
  }

  function buttonByText(label) {
    return $$('.rh-text-btn').find((element) => (element.textContent || '').trim() === label);
  }

  function cards() {
    return $$('.rh-card');
  }

  function rows() {
    return $$('.rh-row');
  }

  function chip(ext) {
    const root = shadowRoot();
    if (!root) return null;
    return root.querySelector(`.rh-chip[data-ext="${ext}"]`);
  }

  function chipNumbers(ext) {
    const element = chip(ext);
    if (!element) return null;
    return {
      count: Number(element.getAttribute('data-count')),
      selected: Number(element.getAttribute('data-selected')),
      text: (element.textContent || '').trim(),
      checked: element.classList.contains('rh-chip-checked'),
      partial: element.classList.contains('rh-chip-partial'),
    };
  }

  async function report() {
    results.errors = results.errors.concat(window.__rhErrors || []);
    const payload = JSON.stringify(results);
    try {
      await fetch('/__results', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
        keepalive: true,
      });
    } catch {
      try {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', '/__results');
        xhr.setRequestHeader('Content-Type', 'application/json');
        xhr.send(payload);
      } catch {
        /* nothing more we can do */
      }
    }
  }

  try {
    await waitUntil(() => window.ResourceHelper && shadowRoot(), 'userscript boot', 15000);
    await waitUntil(
      () => Array.from(document.images).every((image) => image.complete),
      'fixture images to load',
      10000,
    );
    await sleep(250);
  } catch (error) {
    results.errors.push('boot failed: ' + String(error));
    await report();
    return;
  }

  /* ------------------------------------------------------------------ */
  /* 1. Floating robot button and panel                                  */
  /* ------------------------------------------------------------------ */
  try {
    const fab = $('[data-fab]');
    check('floating robot button is rendered', Boolean(fab.querySelector('svg')));
    check('floating badge shows the total resource count', digits(text('[data-fab-badge]')) === 17, text('[data-fab-badge]'));

    await click(fab);
    await waitUntil(() => shadowRoot().querySelector('.rh-panel'), 'panel to open', 5000);
    check('panel opens when the robot button is clicked', Boolean($('.rh-panel')));
    const displayedVersion = ($('[data-version]').textContent || '').trim();
    check(
      'panel shows the script version',
      /^v\d+\.\d+\.\d+$/.test(displayedVersion),
      displayedVersion,
    );
    includes('header shows the total count', text('[data-header-total]'), '17');
  } catch (error) {
    check('panel open block', false, String(error));
  }

  /* ------------------------------------------------------------------ */
  /* 2. Initial sniffing counts                                          */
  /* ------------------------------------------------------------------ */
  try {
    await waitUntil(() => tabCount('image') >= 9, 'initial sniffing', 10000);
    await waitUntil(() => {
      try {
        return Number(rangeByLabel('文件大小').max) >= 3000;
      } catch {
        return false;
      }
    }, 'performance sizes', 10000);
    await sleep(150);

    equal('image tab count', tabCount('image'), 9);
    equal('video tab count', tabCount('video'), 2);
    equal('audio tab count', tabCount('audio'), 2);
    equal('link tab count', tabCount('link'), 4);
    equal('image grid card count', cards().length, 9);
    equal('filtered stat initial', stat('filtered'), 9);
    equal('selected stat initial', stat('selected'), 9);
    equal('total stat initial', stat('total'), 9);

    const svgChip = chipNumbers('svg');
    const pngChip = chipNumbers('png');
    equal('svg extension chip count', svgChip && svgChip.count, 8);
    equal('png extension chip count', pngChip && pngChip.count, 1);
    check('extension chips are checked by default', Boolean(svgChip && svgChip.checked));

    includes('default sorting is by URL', text('[data-sort="url"]'), '↑');
  } catch (error) {
    check('initial counts block', false, String(error));
  }

  /* ------------------------------------------------------------------ */
  /* 3. Image preview size slider                                        */
  /* ------------------------------------------------------------------ */
  try {
    const grid = $('.rh-grid');
    equal('default preview size', grid.style.getPropertyValue('--rh-thumb'), '160px');

    await setRange('预览尺寸', 280);
    equal(
      'preview size slider scales the grid',
      $('.rh-grid').style.getPropertyValue('--rh-thumb'),
      '280px',
    );
    const thumbHeight = parseFloat(getComputedStyle($('.rh-thumb')).height);
    check('thumbnail height follows the slider', Math.abs(thumbHeight - 280) < 2, thumbHeight);

    await setRange('预览尺寸', 160);
  } catch (error) {
    check('preview slider block', false, String(error));
  }

  /* ------------------------------------------------------------------ */
  /* 4. URL filtering: containing text                                   */
  /* ------------------------------------------------------------------ */
  try {
    const input = $('[data-filter-input]');
    setInput(input, 'blue');
    await sleep(150);

    equal('URL filter narrows the list', stat('filtered'), 2);
    equal('URL filter keeps the total', stat('total'), 9);
    equal('selection follows the filtered list', stat('selected'), 2);
    equal('filtered image cards', cards().length, 2);
    equal('tab badge stays at the total', tabCount('image'), 9);

    const svgChip = chipNumbers('svg');
    const pngChip = chipNumbers('png');
    equal('filter updates the svg extension count', svgChip && svgChip.count, 2);
    equal('filter updates the png extension count', pngChip && pngChip.count, 0);

    setInput(input, '');
    await sleep(120);
    equal('clearing the URL filter restores the list', stat('filtered'), 9);
  } catch (error) {
    check('URL contains filter block', false, String(error));
  }

  /* ------------------------------------------------------------------ */
  /* 5. Regex filtering and invalid regex handling                       */
  /* ------------------------------------------------------------------ */
  try {
    await click($('[data-mode="regex"]'));
    const input = $('[data-filter-input]');
    setInput(input, 'blue.*2x');
    await sleep(150);
    equal('regex filter narrows the list', stat('filtered'), 1);
    includes('regex filter URL', $('.rh-card').getAttribute('data-url'), 'blue-2x.svg');

    setInput(input, '[');
    await sleep(150);
    check('invalid regex shows an error', Boolean($('[data-filter-error]')));
    equal('invalid regex keeps every item visible', stat('filtered'), 9);

    setInput(input, '');
    await click($('[data-mode="contains"]'));
    await sleep(100);
    equal('switch back to contains mode', stat('filtered'), 9);
  } catch (error) {
    check('regex filter block', false, String(error));
  }

  /* ------------------------------------------------------------------ */
  /* 6. File size slider                                                 */
  /* ------------------------------------------------------------------ */
  try {
    const sizeSlider = rangeByLabel('文件大小');
    check('size slider has a useful range', Number(sizeSlider.max) >= 3000, sizeSlider.max);

    await setRange('文件大小', 2500);
    equal('size filter hides smaller files', stat('filtered'), 2);
    equal('size filter keeps unknown sizes visible', cards().length, 2);
    equal('size filter updates svg chip', chipNumbers('svg') && chipNumbers('svg').count, 2);
    equal('size filter updates png chip', chipNumbers('png') && chipNumbers('png').count, 0);

    const hideUnknownLabel = $$('.rh-check-label').find((label) =>
      (label.textContent || '').includes('隐藏未知'),
    );
    check('hide-unknown checkbox exists', Boolean(hideUnknownLabel));
    await click(hideUnknownLabel.querySelector('input'));
    equal('hide unknown sizes toggle', stat('filtered'), 1);
    equal('hide unknown updates chips', chipNumbers('svg') && chipNumbers('svg').count, 1);

    await click(hideUnknownLabel.querySelector('input'));
    await setRange('文件大小', 0);
    equal('resetting the size filter restores everything', stat('filtered'), 9);
  } catch (error) {
    check('size slider block', false, String(error));
  }

  /* ------------------------------------------------------------------ */
  /* 7. Sorting                                                          */
  /* ------------------------------------------------------------------ */
  try {
    await click($('[data-sort="size"]'));
    let sizes = cards().map((card) => Number(card.getAttribute('data-size')));
    equal('size sort starts with the largest file', sizes[0], 3600);
    check(
      'size sort descending',
      sizes.every((size, index) => index === 0 || size < 0 || sizes[index - 1] < 0 || sizes[index - 1] >= size),
      sizes,
    );

    await click($('[data-sort="size"]'));
    sizes = cards().map((card) => Number(card.getAttribute('data-size')));
    check(
      'size sort ascending',
      sizes.every((size, index) => index === 0 || size < 0 || sizes[index - 1] < 0 || sizes[index - 1] <= size),
      sizes,
    );
    equal('unknown sizes stay last', sizes[sizes.length - 1], -1);

    await click($('[data-sort="type"]'));
    const exts = cards().map((card) => card.getAttribute('data-ext'));
    equal('type sort starts with png', exts[0], 'png');
    equal('type sort ends with svg', exts[exts.length - 1], 'svg');

    await click($('[data-sort="url"]'));
    const urls = cards().map((card) => card.getAttribute('data-url'));
    check('URL sort starts with bg.svg', urls[0].endsWith('/assets/bg.svg'), urls[0]);
    check('URL sort ends with red.svg', urls[urls.length - 1].endsWith('/assets/red.svg'), urls[urls.length - 1]);
  } catch (error) {
    check('sorting block', false, String(error));
  }

  /* ------------------------------------------------------------------ */
  /* 8. Manual and per-extension selection                               */
  /* ------------------------------------------------------------------ */
  try {
    await click(cards()[0]);
    equal('manual uncheck decreases the selection', stat('selected'), 8);
    equal('tab total is unaffected by selection', stat('total'), 9);

    let svgChip = chipNumbers('svg');
    equal('svg chip selected count after uncheck', svgChip && svgChip.selected, 7);
    includes('svg chip shows selected/count', svgChip && svgChip.text, '7/8');

    await click(chip('png'));
    equal('unchecking the png chip deselects that extension', stat('selected'), 7);
    equal('png chip is unchecked', chipNumbers('png') && chipNumbers('png').selected, 0);

    await click(chip('png'));
    equal('checking the png chip reselects it', stat('selected'), 8);

    await click(chip('svg'));
    equal('checking the svg chip selects all svg files', stat('selected'), 9);
    svgChip = chipNumbers('svg');
    check('svg chip is now checked', Boolean(svgChip && svgChip.checked));

    includes('footer shows selected and total', text('.rh-footer-selected'), '9 / 9 已选');
  } catch (error) {
    check('selection block', false, String(error));
  }

  /* ------------------------------------------------------------------ */
  /* 9. Copy formats                                                     */
  /* ------------------------------------------------------------------ */
  try {
    window.GM_setClipboard = function (data) {
      window.__copied = data;
    };
    await click($('[data-copy]'));
    await sleep(180);
    const copied = String(window.__copied || '');
    const lines = copied.split('\n').filter(Boolean);
    equal('copy outputs every selected link', lines.length, 9);
    check('copy includes a sniffed image URL', copied.includes('/assets/blue.svg'));
    check('copy outputs absolute URLs', lines.every((line) => line.startsWith('http')));
    includes('copy toast reports the count', text('.rh-toast'), '9');

    setSelect($('[data-copy-format]'), 'markdown');
    await sleep(120);
    await click($('[data-copy]'));
    await sleep(180);
    const markdown = String(window.__copied || '');
    check('markdown copy uses image syntax', markdown.startsWith('!['), markdown.slice(0, 80));
    includes('markdown copy has links', markdown, '](');

    setSelect($('[data-copy-format]'), 'text');
    await sleep(100);
  } catch (error) {
    check('copy block', false, String(error));
  }

  /* ------------------------------------------------------------------ */
  /* 10. Video extension chips                                           */
  /* ------------------------------------------------------------------ */
  try {
    await click($('[data-tab="video"]'));
    await waitUntil(() => stat('total') === 2, 'video tab', 3000);
    equal('video list rows', rows().length, 2);
    equal('mp4 chip count', chipNumbers('mp4') && chipNumbers('mp4').count, 1);
    equal('webm chip count', chipNumbers('webm') && chipNumbers('webm').count, 1);

    await click(chip('mp4'));
    equal('mp4 chip deselects its row', stat('selected'), 1);
    await click(chip('mp4'));
    equal('mp4 chip reselects its row', stat('selected'), 2);
  } catch (error) {
    check('video extension block', false, String(error));
  }

  /* ------------------------------------------------------------------ */
  /* 11. Audio tab and links table                                       */
  /* ------------------------------------------------------------------ */
  try {
    await click($('[data-tab="audio"]'));
    await waitUntil(() => stat('total') === 2, 'audio tab', 3000);
    equal('audio rows', rows().length, 2);
    equal('mp3 chip count', chipNumbers('mp3') && chipNumbers('mp3').count, 1);
    equal('ogg chip count', chipNumbers('ogg') && chipNumbers('ogg').count, 1);

    await click($('[data-sort="type"]'));
    const audioExts = rows().map((row) => row.getAttribute('data-ext'));
    equal('audio type sort first', audioExts[0], 'mp3');
    equal('audio type sort last', audioExts[audioExts.length - 1], 'ogg');
  } catch (error) {
    check('audio block', false, String(error));
  }

  try {
    await click($('[data-tab="link"]'));
    await waitUntil(() => stat('total') === 4, 'link tab', 3000);
    equal('link rows', rows().length, 4);
    equal('links do not show extension chips', $$('.rh-chips').length, 0);

    const firstRowCheckbox = rows()[0].querySelector('input[type="checkbox"]');
    await click(firstRowCheckbox);
    equal('link row checkbox updates selection', stat('selected'), 3);
    await click(firstRowCheckbox);
    equal('link row checkbox can be restored', stat('selected'), 4);

    await click($('[data-sort="type"]'));
    const linkExts = rows().map((row) => row.getAttribute('data-ext'));
    equal('unknown link type sorts last', linkExts[linkExts.length - 1], '');
    check('known link types sort first', Boolean(linkExts[0]), linkExts);

    await click($('[data-sort="size"]'));
    equal('links can be sorted by size', rows().length, 4);
  } catch (error) {
    check('links block', false, String(error));
  }

  /* ------------------------------------------------------------------ */
  /* 12. Reset                                                           */
  /* ------------------------------------------------------------------ */
  try {
    await click($('[data-tab="image"]'));
    const input = $('[data-filter-input]');
    setInput(input, 'blue');
    await click($('[data-mode="regex"]'));
    await setRange('文件大小', 1000);
    const hideUnknownLabel = $$('.rh-check-label').find((label) =>
      (label.textContent || '').includes('隐藏未知'),
    );
    if (!hideUnknownLabel.querySelector('input').checked) {
      await click(hideUnknownLabel.querySelector('input'));
    }
    await click(cards()[0]);

    await click($('[data-reset]'));
    await sleep(200);

    equal('reset clears the URL filter', $('[data-filter-input]').value, '');
    check(
      'reset restores contains mode',
      $('[data-mode="contains"]').classList.contains('active'),
    );
    equal('reset restores the size slider', rangeByLabel('文件大小').value, '0');
    check(
      'reset unchecks hide-unknown',
      !$$('.rh-check-label')
        .find((label) => (label.textContent || '').includes('隐藏未知'))
        .querySelector('input').checked,
    );
    equal('reset reselects everything', stat('selected'), 9);
    equal('reset clears filters', stat('filtered'), 9);
    equal('reset returns to the image tab', $('[data-tab="image"]').getAttribute('aria-selected'), 'true');
    equal('reset restores the preview size', $('.rh-grid').style.getPropertyValue('--rh-thumb'), '160px');
    includes('reset toast is shown', text('.rh-toast'), '重置');
    equal('reset restores the text copy format', $('[data-copy-format]').value, 'text');
    includes('reset restores URL sorting', text('[data-sort="url"]'), '↑');

    await click(buttonByText('清空勾选'));
    equal('clear-selection button deselects everything', stat('selected'), 0);
    check('copy is disabled when nothing is selected', $('[data-copy]').disabled);
    await click(buttonByText('全选'));
    equal('select-all button reselects everything', stat('selected'), 9);
  } catch (error) {
    check('reset block', false, String(error));
  }

  /* ------------------------------------------------------------------ */
  /* 13. Keyboard shortcuts and dynamic resources                        */
  /* ------------------------------------------------------------------ */
  try {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await sleep(120);
    check('Escape closes the panel', !shadowRoot().querySelector('.rh-panel'));
    check('robot button returns after closing', Boolean($('[data-fab]')));

    window.ResourceHelper.open();
    await waitUntil(() => shadowRoot().querySelector('.rh-panel'), 'panel reopen', 3000);
    check('public API can reopen the panel', Boolean($('.rh-panel')));

    const dynamic = document.createElement('img');
    dynamic.src = '/assets/dynamic.svg?cache=' + Date.now();
    dynamic.alt = 'dynamic';
    document.body.appendChild(dynamic);
    await waitUntil(() => tabCount('image') === 10, 'dynamic image detection', 8000);
    equal('dynamic image is sniffed', tabCount('image'), 10);
    equal('dynamic image updates the svg chip', chipNumbers('svg') && chipNumbers('svg').count, 9);
  } catch (error) {
    check('keyboard and dynamic block', false, String(error));
  }

  /* ------------------------------------------------------------------ */
  /* 14. Draggable robot button                                          */
  /* ------------------------------------------------------------------ */
  try {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await sleep(150);
    const fab = $('[data-fab]');
    const before = fab.getBoundingClientRect();
    const startX = before.left + before.width / 2;
    const startY = before.top + before.height / 2;
    const pointer = (type, x, y, buttons) =>
      new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        composed: true,
        pointerId: 1,
        pointerType: 'mouse',
        isPrimary: true,
        button: 0,
        buttons,
        clientX: x,
        clientY: y,
      });

    fab.dispatchEvent(pointer('pointerdown', startX, startY, 1));
    fab.dispatchEvent(pointer('pointermove', startX - 120, startY - 80, 1));
    await sleep(80);
    const during = fab.getBoundingClientRect();
    check(
      'robot follows the pointer while dragging',
      Math.abs(during.left - (before.left - 120)) < 2,
      { before: before.left, during: during.left },
    );
    check('dragging class is applied', fab.classList.contains('rh-fab-dragging'));

    fab.dispatchEvent(pointer('pointerup', startX - 120, startY - 80, 0));
    await sleep(120);
    const after = fab.getBoundingClientRect();
    check(
      'robot stays at the drop position',
      Math.abs(after.left - (before.left - 120)) < 2 &&
        Math.abs(after.top - (before.top - 80)) < 2,
      { before: { left: before.left, top: before.top }, after: { left: after.left, top: after.top } },
    );
    check('dragging does not open the panel', !shadowRoot().querySelector('.rh-panel'));
    check('robot style uses left/top', fab.style.left !== '' && fab.style.right === 'auto', {
      left: fab.style.left,
      right: fab.style.right,
    });

    const stored = JSON.parse(localStorage.getItem('resource-helper:settings') || '{}');
    check(
      'robot position is persisted',
      Math.abs(stored.fabPosition?.x - after.left) < 2 &&
        Math.abs(stored.fabPosition?.y - after.top) < 2,
      stored.fabPosition,
    );

    await sleep(80);
    fab.click();
    await waitUntil(() => shadowRoot().querySelector('.rh-panel'), 'panel opens after dragging', 3000);
    check('click after dragging opens the panel', Boolean($('.rh-panel')));

    await click($('[data-reset]'));
    await sleep(200);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await sleep(150);
    const resetFab = $('[data-fab]');
    const resetRect = resetFab.getBoundingClientRect();
    check(
      'reset restores the default robot position',
      resetFab.style.left === '' &&
        Math.abs(window.innerWidth - resetRect.right - 24) <= 2 &&
        Math.abs(window.innerHeight - resetRect.bottom - 24) <= 2,
      {
        left: resetFab.style.left,
        rightGap: window.innerWidth - resetRect.right,
        bottomGap: window.innerHeight - resetRect.bottom,
      },
    );
  } catch (error) {
    check('dragging block', false, String(error));
  }

  /* ------------------------------------------------------------------ */
  /* 15. Rescan button, open-time rescan and backdrop behaviour          */
  /* ------------------------------------------------------------------ */
  try {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await sleep(150);

    const refreshed = document.createElement('img');
    refreshed.src = '/assets/dynamic.svg?rescan=' + Date.now();
    refreshed.alt = 'refresh';
    document.body.appendChild(refreshed);

    window.ResourceHelper.open();
    await waitUntil(() => tabCount('image') === 11, 'rescan on opening the panel', 5000);
    equal('opening the panel re-sniffs new resources', tabCount('image'), 11);

    const rescan = $('[data-rescan]');
    includes('rescan button has a visible label', rescan.textContent, '重新嗅探');
    await click(rescan);
    includes('rescan button triggers a scan', text('.rh-toast'), '重新嗅探');

    const embedded = document.createElement('img');
    embedded.src =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    embedded.alt = 'embedded base64 image';
    document.body.appendChild(embedded);
    await click(rescan);
    await waitUntil(() => tabCount('image') === 12, 'base64 data image sniffing', 5000);
    equal('base64 data image is sniffed', tabCount('image'), 12);

    const dataCard = cards().find((card) =>
      (card.getAttribute('data-url') || '').startsWith('data:image/png'),
    );
    check('base64 image card exists', Boolean(dataCard));
    equal('base64 image extension', dataCard?.getAttribute('data-ext'), 'png');
    check('base64 image size is derived', Number(dataCard?.getAttribute('data-size')) > 0);
    equal('base64 image updates the png chip', chipNumbers('png') && chipNumbers('png').count, 2);
    includes(
      'base64 image preview keeps the data URL',
      dataCard?.querySelector('.rh-thumb img')?.getAttribute('src') || '',
      'data:image/png',
    );

    // Capture anchor downloads instead of writing files during the test.
    const nativeAnchorClick = HTMLAnchorElement.prototype.click;
    window.__downloads = [];
    HTMLAnchorElement.prototype.click = function () {
      if (this.download) {
        window.__downloads.push({ name: this.download, href: this.href });
        return;
      }
      return nativeAnchorClick.call(this);
    };

    try {
      const resultPanel = () => shadowRoot()?.querySelector('.rh-result-panel') ?? null;
      const closeResults = async () => {
        const closeButton = shadowRoot()?.querySelector('[data-result-close]');
        if (closeButton) await click(closeButton);
        await waitUntil(() => !resultPanel(), 'close download results', 3000);
      };

      const packageButton = $('[data-package]');
      const batchButton = $('[data-batch]');
      check('package download is enabled for images', !packageButton.disabled);
      check('batch download is enabled for images', !batchButton.disabled);
      includes('package tooltip shows the selection size', packageButton.closest('.rh-download-wrap')?.getAttribute('title') || '', '张图片');

      await click(packageButton);
      await waitUntil(() => window.__downloads.length >= 1, 'package download', 15000);
      const packageDownload = window.__downloads[0];
      equal('package file name', packageDownload?.name, '资源助手-打包下载.zip');
      const zipBytes = new Uint8Array(await (await fetch(packageDownload.href)).arrayBuffer());
      const zipView = new DataView(zipBytes.buffer);
      equal('package is a ZIP archive', zipView.getUint32(0, true), 0x04034b50);
      const zipText = new TextDecoder('latin1').decode(zipBytes);
      const zipUtf8 = new TextDecoder('utf-8', { fatal: false }).decode(zipBytes);
      includes('package contains the base64 image', zipText, 'embedded-image.png');
      includes('package contains regular images', zipText, 'blue.svg');
      includes('package includes the failure report', zipUtf8, '下载失败清单.txt');

      await waitUntil(() => Boolean(resultPanel()), 'package failure panel', 5000);
      includes('result panel lists the failed image', resultPanel().textContent || '', 'missing.svg');
      includes('result panel shows the failure reason', resultPanel().textContent || '', 'HTTP 404');
      includes('result panel shows the failure count', resultPanel().textContent || '', '失败 1');
      includes(
        'footer shows the failure entry',
        $('[data-failure-chip]')?.textContent || '',
        '下载失败 1',
      );

      window.__copied = '';
      await click($('[data-result-copy]'));
      await waitUntil(
        () => String(window.__copied || '').includes('missing.svg'),
        'copy failed links',
        3000,
      );
      check(
        'copy failed links copies the failed URL',
        String(window.__copied || '').includes('missing.svg'),
      );

      await click($('[data-result-export]'));
      await waitUntil(() => window.__downloads.length >= 2, 'export failure list', 5000);
      equal(
        'failure export file name',
        window.__downloads[1].name,
        '资源助手-下载失败清单.txt',
      );

      await click($('[data-result-retry]'));
      await sleep(800);
      check('retry keeps the failure result open', Boolean(resultPanel()));
      includes('retry still lists the failed image', resultPanel().textContent || '', 'missing.svg');

      await closeResults();
      check('footer failure chip remains after closing', Boolean($('[data-failure-chip]')));

      const splitTypes = $('[data-zip-by-type]');
      await click(splitTypes);
      await click(packageButton);
      await waitUntil(() => window.__downloads.length >= 3, 'split package download', 15000);
      const splitZip = new Uint8Array(
        await (await fetch(window.__downloads[2].href)).arrayBuffer(),
      );
      const splitText = new TextDecoder('latin1').decode(splitZip);
      includes('distinguish types uses a png folder', splitText, 'png/embedded-image.png');
      includes('distinguish types uses an svg folder', splitText, 'svg/blue.svg');
      await waitUntil(() => Boolean(resultPanel()), 'split package failure panel', 5000);
      await closeResults();

      await click(splitTypes);
      const firstCardDownload = Array.from(
        cards()[0].querySelectorAll('.rh-mini-btn'),
      ).find((button) => (button.textContent || '').includes('下载'));
      check('image cards have a download button', Boolean(firstCardDownload));
      await click(firstCardDownload);
      await waitUntil(() => window.__downloads.length >= 4, 'single image download', 8000);
      check(
        'single download has a file name',
        /\.(png|svg|jpe?g|webp|gif)$/i.test(window.__downloads[3].name),
        window.__downloads[3].name,
      );

      await click(buttonByText('清空勾选'));
      await click(cards()[0]);
      await click(cards()[1]);
      const beforeBatch = window.__downloads.length;
      await click(batchButton);
      await waitUntil(
        () => window.__downloads.length >= beforeBatch + 2,
        'batch download',
        15000,
      );
      check(
        'batch download triggers one download per selected image',
        window.__downloads.length >= beforeBatch + 2,
        window.__downloads.length - beforeBatch,
      );
      check('successful batch download closes the result panel', !resultPanel());
      check(
        'successful batch download clears the failure chip',
        !shadowRoot()?.querySelector('[data-failure-chip]'),
      );

      await click($('[data-tab="video"]'));
      await waitUntil(() => stat('total') === 2, 'video tab after downloads', 3000);
      const videoPackage = $('[data-package]');
      const videoBatch = $('[data-batch]');
      check('package download is disabled for videos', videoPackage.disabled);
      check('batch download is disabled for videos', videoBatch.disabled);
      includes(
        'package shows the unsupported tooltip',
        videoPackage.closest('.rh-download-wrap')?.getAttribute('title') || '',
        '该类型不支持下载',
      );
      includes(
        'batch shows the unsupported tooltip',
        videoBatch.closest('.rh-download-wrap')?.getAttribute('title') || '',
        '该类型不支持下载',
      );
      const rowDownload = Array.from(rows()[0].querySelectorAll('.rh-mini-btn')).find(
        (button) => (button.textContent || '').includes('下载'),
      );
      check('row download is disabled for videos', Boolean(rowDownload?.disabled));
      includes(
        'row download shows the unsupported tooltip',
        rowDownload?.closest('.rh-download-hint')?.getAttribute('title') || '',
        '该类型不支持下载',
      );

      const proxyImage = document.createElement('img');
      proxyImage.src = '/_next/image?url=%2Fassets%2Fblue.svg&w=640';
      const mimePicture = document.createElement('picture');
      const mimeSource = document.createElement('source');
      mimeSource.type = 'image/webp';
      mimeSource.srcset = '/assets/mime-webp.jpg';
      const mimeImage = document.createElement('img');
      mimeImage.src = '/assets/mime-webp.jpg';
      mimePicture.append(mimeSource, mimeImage);
      document.body.append(proxyImage, mimePicture);

      await click($('[data-tab="image"]'));
      await click($('[data-rescan]'));
      await waitUntil(() => cards().length >= 14, 'webp and proxy images', 5000);
      const proxyCard = cards().find((card) =>
        (card.getAttribute('data-url') || '').includes('/_next/image'),
      );
      equal('proxy image extension comes from the nested URL', proxyCard?.getAttribute('data-ext'), 'svg');
      const mimeCard = cards().find((card) =>
        (card.getAttribute('data-url') || '').includes('/assets/mime-webp.jpg'),
      );
      equal('source MIME type overrides a jpg URL extension', mimeCard?.getAttribute('data-ext'), 'webp');
      const webpChip = chipNumbers('webp');
      equal('webp chip includes the MIME-typed image', webpChip?.count, 1);
    } finally {
      HTMLAnchorElement.prototype.click = nativeAnchorClick;
    }

    const overlay = $('.rh-overlay');
    const panel = $('.rh-panel');
    const pointerOptions = {
      bubbles: true,
      cancelable: true,
      composed: true,
      pointerId: 7,
      pointerType: 'mouse',
      isPrimary: true,
      button: 0,
      buttons: 1,
      clientX: 200,
      clientY: 200,
    };

    panel.dispatchEvent(new PointerEvent('pointerdown', pointerOptions));
    overlay.dispatchEvent(new PointerEvent('pointermove', pointerOptions));
    overlay.dispatchEvent(new PointerEvent('pointerup', { ...pointerOptions, buttons: 0 }));
    await sleep(150);
    check('dragging from the panel to the backdrop does not close it', Boolean($('.rh-panel')));

    overlay.dispatchEvent(new PointerEvent('pointerdown', pointerOptions));
    overlay.dispatchEvent(new PointerEvent('pointerup', { ...pointerOptions, buttons: 0 }));
    await sleep(200);
    check('clicking the backdrop closes the panel', !shadowRoot().querySelector('.rh-panel'));
  } catch (error) {
    check('rescan and backdrop block', false, String(error));
  }

  /* ------------------------------------------------------------------ */
  /* 16. Runtime errors                                                  */
  /* ------------------------------------------------------------------ */
  try {
    await sleep(200);
    check('no uncaught page errors', (window.__rhErrors || []).length === 0, window.__rhErrors);
    check('no console errors', results.consoleErrors.length === 0, results.consoleErrors);
  } catch (error) {
    check('errors block', false, String(error));
  }

  await report();
})();
