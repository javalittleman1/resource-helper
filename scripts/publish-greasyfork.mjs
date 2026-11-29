#!/usr/bin/env node
/**
 * Publish the built userscript to Greasyfork.
 *
 * Environment variables:
 *   GREASYFORK_COOKIE     required — the browser Cookie header from a logged-in session
 *   GREASYFORK_SCRIPT_ID  optional — target script id; when absent a new script is created
 *   GREASYFORK_CHANGELOG  optional — changelog shown on the new version
 *
 * Usage:
 *   pnpm build
 *   GREASYFORK_COOKIE="..." GREASYFORK_SCRIPT_ID=123456 node scripts/publish-greasyfork.mjs
 *   node scripts/publish-greasyfork.mjs --dry-run
 */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GREASYFORK_BASE, extractScriptId, parseForm } from './lib/greasyfork.mjs';

const projectRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));
const pkg = JSON.parse(readFileSync(resolve(projectRoot, 'package.json'), 'utf8'));
const codePath = resolve(projectRoot, 'dist/resource-helper.user.js');
const descriptionPath = resolve(projectRoot, 'GREASYKFORK.md');

const NAME = '资源助手 Resource Helper';
const SHORT_DESCRIPTION =
  '嗅探并筛选网页中的图片、视频、音频与链接：正则过滤、扩展名与大小筛选、排序、批量复制、图片缩放预览。';

const cookie = (process.env.GREASYFORK_COOKIE ?? '').trim();
const scriptId = (process.env.GREASYFORK_SCRIPT_ID ?? '').trim();
const changelog = (process.env.GREASYFORK_CHANGELOG ?? '').trim() || `v${pkg.version}`;
const dryRun = process.argv.includes('--dry-run');
const skipDescription = process.argv.includes('--skip-description');

const userAgent = `resource-helper-publisher/${pkg.version} (+https://github.com/javalittleman1/resource-helper)`;

function log(message) {
  console.log(`[greasyfork] ${message}`);
}

function fail(message) {
  console.error(`[greasyfork] ERROR: ${message}`);
  process.exit(1);
}

if (!existsSync(codePath)) {
  fail(`Missing ${codePath}. Run "pnpm build" first.`);
}
if (!existsSync(descriptionPath)) {
  fail(`Missing ${descriptionPath}.`);
}

const code = readFileSync(codePath, 'utf8');
const markdown = readFileSync(descriptionPath, 'utf8');
const versionMatch = /\/\/ @version\s+(\S+)/.exec(code);
const builtVersion = versionMatch?.[1] ?? '(unknown)';

log(`userscript: ${codePath} (${code.length} bytes, version ${builtVersion})`);
log(`description: ${descriptionPath} (${markdown.length} bytes)`);
log(`target: ${scriptId ? `script ${scriptId}` : 'new script'}`);

if (dryRun) {
  log('dry run: validated inputs, no HTTP requests were made.');
  process.exit(0);
}

if (!cookie) {
  log('GREASYFORK_COOKIE is not configured — skipping the Greasyfork upload.');
  log('Set the repository secret GREASYFORK_COOKIE (and optionally GREASYFORK_SCRIPT_ID) to enable it.');
  process.exit(0);
}

if (!scriptId && process.env.GREASYFORK_REQUIRE_ID === '1') {
  log('GREASYFORK_SCRIPT_ID is not configured — skipping to avoid creating duplicate scripts.');
  log('Publish the script once from the Greasyfork website, then add the id as a repository secret.');
  process.exit(0);
}

function headers(referer) {
  const result = {
    Cookie: cookie,
    'User-Agent': userAgent,
    Accept: 'text/html,application/xhtml+xml',
  };
  if (referer) result.Referer = referer;
  return result;
}

async function getHtml(url) {
  const response = await fetch(url, { headers: headers(), redirect: 'follow' });
  const html = await response.text();
  if (!response.ok) fail(`GET ${url} failed with HTTP ${response.status}: ${excerpt(html)}`);
  if (/\/users\/sign_in/.test(response.url)) {
    fail('Greasyfork redirected to the sign-in page. GREASYFORK_COOKIE is invalid or expired.');
  }
  return { html, url: response.url };
}

async function postForm(action, fields, referer) {
  const form = new FormData();
  for (const [key, value] of fields) form.append(key, value);
  const response = await fetch(new URL(action, GREASYFORK_BASE), {
    method: 'POST',
    body: form,
    headers: headers(referer),
    redirect: 'follow',
  });
  const html = await response.text();
  if (/\/users\/sign_in/.test(response.url)) {
    fail('Greasyfork redirected to the sign-in page. GREASYFORK_COOKIE is invalid or expired.');
  }
  if (!response.ok) {
    fail(`POST ${action} failed with HTTP ${response.status}: ${excerpt(html)}`);
  }
  return { html, url: response.url };
}

function excerpt(html) {
  return String(html)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 400);
}

function replaceFields(target, source) {
  for (const [key, value] of Object.entries(source)) {
    target.set(key, value);
  }
}

async function updateDescription(id) {
  if (skipDescription) {
    log('description update skipped (--skip-description).');
    return;
  }

  const editUrl = `${GREASYFORK_BASE}/en/scripts/${id}/edit`;
  log(`fetching the edit form: ${editUrl}`);
  const { html } = await getHtml(editUrl);

  let form;
  try {
    form = parseForm(html, 'script[name]');
  } catch (error) {
    log(`could not find the edit form (${error.message}); description not updated.`);
    return;
  }

  const fields = new Map(form.fields);
  replaceFields(fields, {
    'script[description]': SHORT_DESCRIPTION,
    'script[additional_info]': markdown,
  });

  const result = await postForm(form.action || `/en/scripts/${id}`, fields, editUrl);
  log(`description updated: ${result.url}`);
}

async function uploadNewVersion(id) {
  const newVersionUrl = `${GREASYFORK_BASE}/en/scripts/${id}/versions/new`;
  log(`fetching the new-version form: ${newVersionUrl}`);
  const { html } = await getHtml(newVersionUrl);

  let form;
  try {
    form = parseForm(html, 'script_version[code]');
  } catch (error) {
    fail(`could not find the version form: ${error.message}`);
  }

  const fields = new Map(form.fields);
  fields.set('script_version[code]', code);
  fields.set('script_version[changelog]', changelog);

  const result = await postForm(form.action || `/en/scripts/${id}/versions`, fields, newVersionUrl);
  log(`version upload submitted: ${result.url}`);
  return result;
}

async function createScript() {
  const newScriptUrl = `${GREASYFORK_BASE}/en/scripts/new`;
  log(`fetching the new-script form: ${newScriptUrl}`);
  const { html } = await getHtml(newScriptUrl);

  let form;
  try {
    form = parseForm(html, 'script[code]');
  } catch (error) {
    fail(`could not find the new-script form: ${error.message}`);
  }

  const fields = new Map(form.fields);
  replaceFields(fields, {
    'script[name]': NAME,
    'script[description]': SHORT_DESCRIPTION,
    'script[code]': code,
    'script[additional_info]': markdown,
  });
  if (fields.has('script[language]')) fields.set('script[language]', 'zh-CN');
  if (fields.has('script[license]')) fields.set('script[license]', 'MIT');

  const result = await postForm(form.action || '/en/scripts', fields, newScriptUrl);
  const newId = extractScriptId(result.url) || extractScriptId(result.html);
  if (!newId) {
    fail(
      'the script was submitted but the new script id could not be detected. ' +
        'Open Greasyfork, copy the script id and set GREASYFORK_SCRIPT_ID for future releases.',
    );
  }

  log(`created script ${newId}: ${GREASYFORK_BASE}/en/scripts/${newId}`);
  log(`set the GREASYFORK_SCRIPT_ID repository secret to "${newId}" for future updates.`);
  await updateDescription(newId);
}

async function main() {
  if (scriptId) {
    await uploadNewVersion(scriptId);
    await updateDescription(scriptId);
    log(`done: ${GREASYFORK_BASE}/en/scripts/${scriptId}`);
  } else {
    await createScript();
    log('done: created a new Greasyfork script.');
  }
}

main().catch((error) => {
  fail(error instanceof Error ? error.stack ?? error.message : String(error));
});
