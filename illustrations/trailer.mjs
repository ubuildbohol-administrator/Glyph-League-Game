// Records the trailer (public/trailer/) frame by frame to public/trailer/glyph-trailer.mp4, so every frame is perfect
// however slow the machine. Dev tool only: needs puppeteer-core, Edge or Chrome, and ffmpeg on PATH.
// Usage: node illustrations/trailer.mjs [--fps 60] [--stills 2,10,36]  (--stills writes JPGs to illustrations/trailer-stills/)
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { extname, join } from 'node:path';
import puppeteer from 'puppeteer-core';

process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const arg = name => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : null; };
const fps = Number(arg('fps') || 60), stills = arg('stills');
const browsers = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'];
const executablePath = browsers.find(existsSync);
if (!executablePath) throw new Error('Install Edge or Chrome to record the trailer.');

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.webp': 'image/webp', '.ttf': 'font/ttf', '.svg': 'image/svg+xml' };
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = join('public', path.endsWith('/') ? path + 'index.html' : path);
  if (path.includes('..') || !existsSync(file)) return res.writeHead(404).end();
  res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' }).end(readFileSync(file));
}).listen(0);
const port = server.address().port;
const browser = await puppeteer.launch({ executablePath, headless: 'new', args: ['--autoplay-policy=no-user-gesture-required'] });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080 });
  page.on('pageerror', e => console.error('page:', e.message));
  await page.goto(`http://localhost:${port}/trailer/?capture`);
  await page.evaluate(() => window.trailer.ready);
  const DUR = await page.evaluate(() => window.trailer.DUR);
  const jpeg = async t => Buffer.from((await page.evaluate(t => window.trailer.frame(t), t)).split(',')[1], 'base64');
  if (stills) {
    mkdirSync('illustrations/trailer-stills', { recursive: true });
    for (const t of stills.split(',').map(Number)) writeFileSync(`illustrations/trailer-stills/${t}.jpg`, await jpeg(t));
    console.log('Stills written to illustrations/trailer-stills/');
  } else {
    writeFileSync('illustrations/trailer-score.wav', Buffer.from(await page.evaluate(() => window.trailer.audio()), 'base64'));
    const ff = spawn('ffmpeg', ['-y', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-', '-i', 'illustrations/trailer-score.wav',
      '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-tune', 'film', '-pix_fmt', 'yuv420p', '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart',
      'public/trailer/glyph-trailer.mp4'], { stdio: ['pipe', 'inherit', 'inherit'] });
    const done = new Promise((ok, fail) => ff.on('close', code => code ? fail(new Error('ffmpeg exited ' + code)) : ok()));
    const total = Math.round(DUR * fps);
    for (let i = 0; i < total; i++) {
      if (!ff.stdin.write(await jpeg(i / fps))) await new Promise(r => ff.stdin.once('drain', r));
      if (i % fps === 0) process.stdout.write(`\r${Math.round(i / fps)}/${Math.round(DUR)} s`);
    }
    ff.stdin.end();
    await done;
    console.log('\nWrote public/trailer/glyph-trailer.mp4');
  }
} finally {
  await browser.close();
  server.close();
}
