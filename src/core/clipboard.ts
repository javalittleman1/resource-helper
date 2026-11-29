interface GmClipboard {
  GM_setClipboard?: (data: string, info?: string | { type?: string; mimetype?: string }) => void;
}

/** Copy text to the clipboard, trying GM_setClipboard, the async API, then a textarea. */
export async function copyText(text: string): Promise<boolean> {
  const gm = globalThis as unknown as GmClipboard;
  if (typeof gm.GM_setClipboard === 'function') {
    try {
      gm.GM_setClipboard(text, 'text');
      return true;
    } catch {
      /* try the next strategy */
    }
  }

  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* try the next strategy */
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    textarea.remove();
    return ok;
  } catch {
    return false;
  }
}
