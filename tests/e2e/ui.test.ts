import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

interface CheckResult {
  name: string;
  pass: boolean;
  detail: unknown;
}

interface PageResults {
  checks: CheckResult[];
  errors: string[];
  consoleErrors: string[];
}

const projectRoot = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const fixturesDir = resolve(projectRoot, 'tests/e2e/fixtures');
const userscriptPath = resolve(projectRoot, 'dist/resource-helper.user.js');

const MIME_TYPES: Record<string, string> = {
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.pdf': 'application/pdf',
  '.zip': 'application/zip',
  '.txt': 'text/plain; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
};

const SVG_ASSETS: Record<string, { size: number; color: string }> = {
  '/assets/red.svg': { size: 600, color: '#ef4444' },
  '/assets/blue.svg': { size: 1200, color: '#3b82f6' },
  '/assets/blue-2x.svg': { size: 2400, color: '#2563eb' },
  '/assets/green.svg': { size: 3600, color: '#22c55e' },
  '/assets/bg.svg': { size: 800, color: '#f59e0b' },
  '/assets/inline.svg': { size: 400, color: '#ec4899' },
  '/assets/og.svg': { size: 1600, color: '#8b5cf6' },
  '/assets/dynamic.svg': { size: 1000, color: '#a855f7' },
};

const BINARY_ASSETS: Record<string, { size: number; type: string }> = {
  '/media/clip.mp4': { size: 1500, type: 'video/mp4' },
  '/media/stream.webm': { size: 2500, type: 'video/webm' },
  '/media/tone.mp3': { size: 900, type: 'audio/mpeg' },
  '/media/tone.ogg': { size: 1100, type: 'audio/ogg' },
  '/files/report.pdf': { size: 5000, type: 'application/pdf' },
  '/files/archive.zip': { size: 10000, type: 'application/zip' },
  '/files/notes.txt': { size: 120, type: 'text/plain' },
};

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

function svgBuffer(size: number, color: string): Buffer {
  const head = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="160"><rect width="100%" height="100%" rx="16" fill="${color}"/><text x="20" y="90" font-size="28" fill="#ffffff">${color}</text>`;
  const tail = '</svg>';
  const padding = Math.max(0, size - Buffer.byteLength(head + tail) - 7);
  const buffer = Buffer.from(`${head}<!--${'x'.repeat(padding)}-->${tail}`);
  if (buffer.byteLength !== size) throw new Error(`svg size mismatch: ${buffer.byteLength} != ${size}`);
  return buffer;
}

function findChrome(): string {
  if (process.env.CHROME_PATH && existsSync(process.env.CHROME_PATH)) {
    return process.env.CHROME_PATH;
  }

  const programFiles = process.env.PROGRAMFILES ?? 'C:\\Program Files';
  const programFilesX86 = process.env['PROGRAMFILES(X86)'] ?? 'C:\\Program Files (x86)';
  const localAppData = process.env.LOCALAPPDATA ?? '';

  const candidates = [
    join(programFiles, 'Google/Chrome/Application/chrome.exe'),
    join(programFilesX86, 'Google/Chrome/Application/chrome.exe'),
    join(localAppData, 'Google/Chrome/Application/chrome.exe'),
    join(programFilesX86, 'Microsoft/Edge/Application/msedge.exe'),
    join(programFiles, 'Microsoft/Edge/Application/msedge.exe'),
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }

  throw new Error(
    'No Chrome/Chromium executable found. Set CHROME_PATH to run the end-to-end test.',
  );
}

function stopProcess(child: ChildProcess): void {
  try {
    if (!child.killed) child.kill();
  } catch {
    /* already gone */
  }
}

test(
  'resource helper works end to end in a real browser',
  { timeout: 120_000 },
  async () => {
    assert.ok(
      existsSync(userscriptPath),
      `Missing ${userscriptPath}. Run "pnpm build" before the e2e test.`,
    );

    const pageHtml = readFileSync(join(fixturesDir, 'page.html'));
    const inpageJs = readFileSync(join(fixturesDir, 'inpage.js'));
    const userscript = readFileSync(userscriptPath);

    let resolveResults: (results: PageResults) => void = () => {};
    let rejectResults: (error: Error) => void = () => {};
    const resultsPromise = new Promise<PageResults>((resolve, reject) => {
      resolveResults = resolve;
      rejectResults = reject;
    });

    const server = http.createServer((request, response) => {
      const url = new URL(request.url ?? '/', 'http://127.0.0.1');
      const pathname = decodeURIComponent(url.pathname);

      if (request.method === 'POST' && pathname === '/__results') {
        const chunks: Buffer[] = [];
        request.on('data', (chunk: Buffer) => chunks.push(chunk));
        request.on('end', () => {
          response.writeHead(204).end();
          const raw = Buffer.concat(chunks).toString('utf8');
          try {
            const parsed = JSON.parse(raw) as PageResults;
            console.error(
              `[e2e] received ${parsed.checks?.length ?? 0} checks, ${parsed.errors?.length ?? 0} errors, body ${raw.length} bytes`,
            );
            resolveResults(parsed);
          } catch (error) {
            console.error(`[e2e] invalid results payload: ${raw.slice(0, 500)}`);
            rejectResults(error instanceof Error ? error : new Error(String(error)));
          }
        });
        return;
      }

      const send = (status: number, body: Buffer, type: string): void => {
        response.writeHead(status, {
          'Content-Type': type,
          'Content-Length': String(body.byteLength),
          'Cache-Control': 'no-store',
        });
        response.end(body);
      };

      if (pathname === '/test.html') return send(200, pageHtml, MIME_TYPES['.html']!);
      if (pathname === '/inpage.js') return send(200, inpageJs, MIME_TYPES['.js']!);
      if (pathname === '/resource-helper.user.js') {
        return send(200, userscript, MIME_TYPES['.js']!);
      }

      const svg = SVG_ASSETS[pathname];
      if (svg) return send(200, svgBuffer(svg.size, svg.color), MIME_TYPES['.svg']!);
      if (pathname === '/assets/logo.png') return send(200, TINY_PNG, MIME_TYPES['.png']!);

      const binary = BINARY_ASSETS[pathname];
      if (binary) {
        return send(200, Buffer.alloc(binary.size, 0x61), binary.type);
      }

      if (pathname === '/page/about') {
        return send(200, Buffer.from('<html><body>about</body></html>'), MIME_TYPES['.html']!);
      }

      send(404, Buffer.alloc(0), 'text/plain');
    });

    await new Promise<void>((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const port = (server.address() as AddressInfo).port;

    const chromePath = findChrome();
    const userDataDir = mkdtempSync(join(tmpdir(), 'resource-helper-chrome-'));
    const pageUrl = `http://127.0.0.1:${port}/test.html`;

    const chrome = spawn(
      chromePath,
      [
        '--headless=new',
        '--disable-gpu',
        '--no-sandbox',
        '--disable-dev-shm-usage',
        '--no-first-run',
        '--no-default-browser-check',
        '--disable-extensions',
        '--disable-background-networking',
        '--disable-component-update',
        '--disable-sync',
        '--metrics-recording-only',
        '--mute-audio',
        '--window-size=1440,900',
        `--user-data-dir=${userDataDir}`,
        pageUrl,
      ],
      { stdio: 'ignore', windowsHide: true },
    );

    let settled = false;
    const timeout = setTimeout(() => {
      if (settled) return;
      settled = true;
      rejectResults(new Error('Timed out waiting for the in-page e2e results (60s).'));
    }, 60_000);

    chrome.once('exit', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      rejectResults(new Error(`Chrome exited before reporting results (code ${code ?? 'null'}).`));
    });

    try {
      const results = await resultsPromise;
      settled = true;
      clearTimeout(timeout);

      const failures = results.checks.filter((entry) => !entry.pass);
      assert.deepEqual(
        failures,
        [],
        JSON.stringify(
          {
            failures,
            pageErrors: results.errors,
            consoleErrors: results.consoleErrors,
            totalChecks: results.checks.length,
          },
          null,
          2,
        ),
      );
      assert.deepEqual(results.errors, [], 'uncaught page errors');
      assert.deepEqual(results.consoleErrors, [], 'console errors');
      assert.ok(
        results.checks.length >= 40,
        `expected at least 40 assertions, received ${results.checks.length}`,
      );
    } finally {
      clearTimeout(timeout);
      stopProcess(chrome);
      await new Promise<void>((resolve) => server.close(() => resolve()));
      try {
        rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
      } catch {
        /* the temporary profile can be left behind on locked Windows files */
      }
    }
  },
);
