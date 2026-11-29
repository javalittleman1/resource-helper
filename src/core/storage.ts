interface GmStorage {
  GM_getValue?: <T>(key: string, defaultValue: T) => T;
  GM_setValue?: <T>(key: string, value: T) => void;
}

const gm = globalThis as unknown as GmStorage;
const PREFIX = 'resource-helper:';

function localStorageAvailable(): boolean {
  try {
    return typeof localStorage !== 'undefined';
  } catch {
    return false;
  }
}

/** Read a persisted preference (GM storage first, localStorage as fallback). */
export function loadStored<T>(key: string, fallback: T): T {
  try {
    if (typeof gm.GM_getValue === 'function') {
      return gm.GM_getValue<T>(key, fallback);
    }
  } catch {
    /* fall through to localStorage */
  }

  try {
    if (localStorageAvailable()) {
      const raw = localStorage.getItem(`${PREFIX}${key}`);
      if (raw !== null) return JSON.parse(raw) as T;
    }
  } catch {
    /* ignore corrupt or blocked storage */
  }

  return fallback;
}

export function saveStored<T>(key: string, value: T): void {
  try {
    if (typeof gm.GM_setValue === 'function') {
      gm.GM_setValue<T>(key, value);
      return;
    }
  } catch {
    /* fall through to localStorage */
  }

  try {
    if (localStorageAvailable()) {
      localStorage.setItem(`${PREFIX}${key}`, JSON.stringify(value));
    }
  } catch {
    /* ignore quota or privacy errors */
  }
}
