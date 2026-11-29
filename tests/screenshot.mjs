import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));
const pageHtml = readFileSync(resolve(projectRoot, 'tests/screenshot/page.html'));
const userscript = readFileSync(resolve(projectRoot, 'dist/resource-helper.user.js'));
const outputPath = resolve(projectRoot, 'docs/screenshot.png');

const gallery = {
  'aurora.jpg': { size: 480_000, from: '#7c3aed', to: '#22d3ee' },
  'forest.jpg': { size: 1_200_000, from: '#16a34a', to: '#84cc16' },
  'ocean.webp': { size: 760_000, from: '#0ea5e9', to: '#6366f1' },
  'desert.png': { size: 320_000, from: '#f59e0b', to: '#ef4444' },
  'neon.jpg': { size: 2_400_000, from: '#ec4899', to: '#8b5cf6' },
  'portrait.jpg': { size: 640_000, from: '#f97316', to: '#f43f5e' },
  'abstract.webp': { size: 1_100_000, from: '#06b6d4', to: '#3b82f6' },
  'texture.png': { size: 210_000, from: '#64748b', to: '#0f172a' },
  'sky.jpg': { size: 900_000, from: '#38bdf8', to: '#a78bfa' },
  'minimal.svg': { size: 46_000, from: '#e2e8f0', to: '#94a3b8' },
  'retro.gif': { size: 380_000, from: '#f43f5e', to: '#f59e0b' },
  'wide.jpg': { size: 1_600_000, from: '#14b8a6', to: '#0ea5e9' },
};

function gradientSvg(size, from, to) {
  const head = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 320" width="480" height="320"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><rect width="480" height="320" fill="url(#g)"/><circle cx="380" cy="70" r="120" fill="#ffffff" opacity="0.16"/><circle cx="80" cy="270" r="150" fill="#000000" opacity="0.12"/><circle cx="240" cy="160" r="46" fill="#ffffff" opacity="0.1"/>`;
  const tail = '</svg>';
  const padding = Math.max(0, size - Buffer.byteLength(head + tail) - 7);
  return Buffer.from(`${head}<!--${'x'.repeat(padding)}-->${tail}`);
}

function binary(size) {
  return Buffer.alloc(size, 0x61);
}

function findChrome() {
  if (process.env.CHROME_PATH && existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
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
  ].filter(Boolean);
  for (const candidate of candidates) if (existsSync(candidate)) return candidate;
  throw new Error('No Chrome/Chromium found. Set CHROME_PATH.');
}

const cache = new Map();
function asset(pathname) {
  if (cache.has(pathname)) return cache.get(pathname);
  const name = pathname.replace(/^\/gallery\//, '');
  const meta = gallery[name];
  if (!meta) return null;
  const body = gradientSvg(meta.size, meta.from, meta.to);
  const entry = { body, type: 'image/svg+xml' };
  cache.set(pathname, entry);
  return entry;
}

const server = createServer((request, response) => {
  const { pathname } = new URL(request.url ?? '/', 'http://127.0.0.1');
  const send = (status, body, type) => {
    response.writeHead(status, {
      'Content-Type': type,
      'Content-Length': String(body.byteLength),
      'Cache-Control': 'no-store',
    });
    response.end(body);
  };

  if (pathname === '/' || pathname === '/index.html') {
    return send(200, pageHtml, 'text/html; charset=utf-8');
  }
  if (pathname === '/resource-helper.user.js') {
    return send(200, userscript, 'text/javascript; charset=utf-8');
  }
  if (pathname.startsWith('/gallery/')) {
    const found = asset(pathname);
    if (found) return send(200, found.body, found.type);
  }
  if (pathname === '/media/showreel.mp4') return send(200, binary(2_000_000), 'video/mp4');
  if (pathname === '/media/interview.webm') return send(200, binary(3_200_000), 'video/webm');
  if (pathname === '/media/live.m3u8') return send(200, binary(60_000), 'application/vnd.apple.mpegurl');
  if (pathname === '/media/ambient.mp3') return send(200, binary(1_400_000), 'audio/mpeg');
  if (pathname === '/media/piano.wav') return send(200, binary(2_800_000), 'audio/wav');
  send(404, Buffer.alloc(0), 'text/plain');
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;

mkdirSync(resolve(projectRoot, 'docs'), { recursive: true });

const chrome = spawn(
  findChrome(),
  [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--hide-scrollbars',
    '--force-device-scale-factor=1',
    '--window-size=1440,900',
    '--virtual-time-budget=15000',
    `--screenshot=${outputPath}`,
    `http://127.0.0.1:${port}/`,
  ],
  { stdio: 'ignore', windowsHide: true },
);

const exited = new Promise((resolve) => chrome.once('exit', resolve));
const timer = setTimeout(() => chrome.kill(), 90_000);
await exited;
clearTimeout(timer);
server.close();

if (!existsSync(outputPath) || statSync(outputPath).size < 10_000) {
  throw new Error(`Screenshot was not created at ${outputPath}`);
}

console.log(`Screenshot written to ${outputPath} (${statSync(outputPath).size} bytes)`);
