import { createApp } from 'vue';
import App from './App.vue';
import panelCss from './style.css?inline';
import { useResourceStore } from './store/useResourceStore.ts';
import { VERSION } from './version.ts';

const HOST_ID = 'resource-helper-host';

interface GmMenu {
  GM_registerMenuCommand?: (name: string, callback: () => void) => void;
}

function mount(): void {
  if (document.getElementById(HOST_ID)) return;

  const host = document.createElement('div');
  host.id = HOST_ID;
  host.style.cssText =
    'position:fixed;inset:0;z-index:2147483647;pointer-events:none;display:block;';

  const shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = panelCss;
  shadow.appendChild(style);

  const appRoot = document.createElement('div');
  appRoot.id = 'resource-helper-app';
  shadow.appendChild(appRoot);

  // documentElement is a safer parent than body for position:fixed panels.
  document.documentElement.appendChild(host);

  createApp(App).mount(appRoot);

  const store = useResourceStore();
  store.startSniffing();

  window.ResourceHelper = {
    version: VERSION,
    open: () => store.openPanel(),
    close: () => store.closePanel(),
    toggle: () => store.togglePanel(),
    rescan: () => store.refresh(),
  };

  const gm = globalThis as unknown as GmMenu;
  if (typeof gm.GM_registerMenuCommand === 'function') {
    gm.GM_registerMenuCommand('打开资源助手', () => store.openPanel());
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', mount, { once: true });
} else {
  mount();
}
