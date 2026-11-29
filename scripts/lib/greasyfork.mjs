const NAMED_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

/** Decode the handful of HTML entities that appear in form attributes. */
export function decodeHtmlEntities(value) {
  return String(value)
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(Number.parseInt(code, 16)))
    .replace(/&([a-z]+);/gi, (match, name) => NAMED_ENTITIES[name.toLowerCase()] ?? match);
}

/**
 * Find the <form> that contains `mustIncludeField` and collect its action and
 * hidden/text input values (including the Rails authenticity_token).
 */
export function parseForm(html, mustIncludeField) {
  const forms = html.match(/<form\b[\s\S]*?<\/form>/gi) ?? [];
  const form = forms.find((candidate) => candidate.includes(mustIncludeField));
  if (!form) throw new Error(`No form containing "${mustIncludeField}" was found`);

  const actionMatch = /<form\b[^>]*\baction="([^"]*)"/i.exec(form);
  const action = decodeHtmlEntities(actionMatch?.[1] ?? '');
  const fields = new Map();

  for (const match of form.matchAll(/<input\b[^>]*>/gi)) {
    const tag = match[0];
    const name = /\bname="([^"]*)"/i.exec(tag)?.[1];
    if (!name) continue;
    const value = /\bvalue="([^"]*)"/i.exec(tag)?.[1] ?? '';
    fields.set(decodeHtmlEntities(name), decodeHtmlEntities(value));
  }

  return { action, fields };
}

/** Extract a Greasyfork script id from a URL such as `/en/scripts/1234-name`. */
export function extractScriptId(url) {
  const match = /\/scripts\/(\d+)(?:-|\/|$)/.exec(String(url));
  return match?.[1] ?? '';
}

export const GREASYFORK_BASE = 'https://greasyfork.org';
