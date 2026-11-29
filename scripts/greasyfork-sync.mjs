#!/usr/bin/env node
/**
 * Trigger Greasy Fork's GitHub webhook to sync a release immediately.
 *
 * GitHub Actions environment variables:
 *   GREASYFORK_WEBHOOK_URL     Greasy Fork payload URL (repository secret)
 *   GREASYFORK_WEBHOOK_SECRET  Greasy Fork webhook secret (repository secret)
 *   RELEASE_TAG                Release tag, falls back to GITHUB_REF_NAME
 *   RELEASE_NAME               Release title shown as the changelog
 *   GREASYFORK_SCRIPT_ID       Greasy Fork script id, defaults to 608091
 *
 * Without the two secrets the script prints a notice and exits successfully,
 * so forks and pull requests do not fail.
 *
 * Usage:
 *   node scripts/greasyfork-sync.mjs --dry-run
 *   GREASYFORK_WEBHOOK_URL=... GREASYFORK_WEBHOOK_SECRET=... RELEASE_TAG=v1.0.1 node scripts/greasyfork-sync.mjs
 */
import { createHmac } from 'node:crypto';

const WEBHOOK_URL = (process.env.GREASYFORK_WEBHOOK_URL ?? '').trim();
const WEBHOOK_SECRET = (process.env.GREASYFORK_WEBHOOK_SECRET ?? '').trim();
const REPOSITORY = (process.env.GREASYFORK_REPOSITORY ?? 'javalittleman1/resource-helper').trim();
const TAG = (process.env.RELEASE_TAG ?? process.env.GITHUB_REF_NAME ?? '').trim();
const ASSET_NAME = (process.env.GREASYFORK_ASSET_NAME ?? 'resource-helper.user.js').trim();
const SCRIPT_ID = (process.env.GREASYFORK_SCRIPT_ID ?? '608091').trim();
const DEFAULT_BRANCH = (process.env.GREASYFORK_DEFAULT_BRANCH ?? 'main').trim();
const RELEASE_NAME = (process.env.RELEASE_NAME ?? `资源助手 ${TAG}`).trim();
const DRY_RUN = process.argv.includes('--dry-run') || process.env.DRY_RUN === '1';

function log(message) {
  console.log(`[greasyfork-sync] ${message}`);
}

function fail(message) {
  console.error(`[greasyfork-sync] ERROR: ${message}`);
  process.exit(1);
}

if (!TAG) {
  fail('RELEASE_TAG (or GITHUB_REF_NAME) is required.');
}

if (!WEBHOOK_URL || !WEBHOOK_SECRET) {
  log('GREASYFORK_WEBHOOK_URL / GREASYFORK_WEBHOOK_SECRET are not configured — skipping.');
  process.exit(0);
}

const payload = JSON.stringify({
  action: 'published',
  repository: {
    full_name: REPOSITORY,
    html_url: `https://github.com/${REPOSITORY}`,
    clone_url: `https://github.com/${REPOSITORY}.git`,
    default_branch: DEFAULT_BRANCH,
  },
  release: {
    name: RELEASE_NAME,
    tag_name: TAG,
    assets: [
      {
        name: ASSET_NAME,
        browser_download_url: `https://github.com/${REPOSITORY}/releases/download/${TAG}/${ASSET_NAME}`,
      },
    ],
  },
});

const signature = `sha1=${createHmac('sha1', WEBHOOK_SECRET).update(payload).digest('hex')}`;

log(`release event: ${TAG} (${RELEASE_NAME})`);
log(`asset: https://github.com/${REPOSITORY}/releases/download/${TAG}/${ASSET_NAME}`);

if (DRY_RUN) {
  console.log(payload);
  log(`dry run: signature prefix ${signature.slice(0, 18)}…, no request sent.`);
  process.exit(0);
}

const response = await fetch(WEBHOOK_URL, {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'X-GitHub-Event': 'release',
    'X-Hub-Signature': signature,
    'User-Agent': 'GitHub-Hookshot/resource-helper',
  },
  body: payload,
});

const body = await response.text();
if (!response.ok) {
  fail(`Greasy Fork responded with HTTP ${response.status}: ${body.slice(0, 500)}`);
}

let result;
try {
  result = JSON.parse(body);
} catch {
  fail(`Greasy Fork returned an unexpected response: ${body.slice(0, 500)}`);
}

const updated = Array.isArray(result.updated_scripts) ? result.updated_scripts : [];
const failed = Array.isArray(result.updated_failed) ? result.updated_failed : [];
const scriptPattern = new RegExp(`/scripts/${SCRIPT_ID}(?:-|$)`);

if (failed.length > 0) {
  fail(`Greasy Fork failed to update: ${failed.join(', ')}`);
}
if (!updated.some((url) => scriptPattern.test(String(url)))) {
  fail(
    `Greasy Fork did not report script ${SCRIPT_ID} as updated. Response: ${body.slice(0, 500)}`,
  );
}

log(`synced: ${updated.join(', ')}`);
