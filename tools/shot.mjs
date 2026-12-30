// node tools/shot.mjs <browser.exe> <page under repo root, e.g. store/demo.html> <out.png> <width> <height> [--ext]
// Serves the repo over http://127.0.0.1, opens the page at an exact viewport size and saves a PNG. --ext loads extension/.
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, existsSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, extname } from 'node:path';
import http from 'node:http';

const [browser, page, out, W, H] = process.argv.slice(2);
const ext = process.argv.includes('--ext');
const root = resolve(new URL('..', import.meta.url).pathname.replace(/^\/(\w:)/, '$1'));
const extDir = join(root, 'extension');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const profile = mkdtempSync(join(tmpdir(), 'ad-to-art-profile-'));
const args = [`--user-data-dir=${profile}`, '--remote-debugging-port=0', '--headless=new', '--no-first-run', '--hide-scrollbars'];
if (ext) args.push(`--disable-extensions-except=${extDir}`, `--load-extension=${extDir}`);
const child = spawn(browser, [...args, 'about:blank'], { stdio: 'ignore' });
const done = async (code) => { try { child.kill(); } catch {} srv.close(); await sleep(500); try { rmSync(profile, { recursive: true, force: true }); } catch {} process.exit(code); };
setTimeout(() => { console.error('timeout'); done(3); }, 55000);

const types = { '.html': 'text/html', '.jpg': 'image/jpeg', '.png': 'image/png', '.js': 'text/javascript' };
const srv = http.createServer((q, r) => {
  const f = join(root, decodeURIComponent(q.url.split('?')[0]));
  if (!f.startsWith(root) || !existsSync(f)) { r.statusCode = 404; return r.end(); }
  r.setHeader('Content-Type', types[extname(f)] ?? 'application/octet-stream'); r.end(readFileSync(f));
}).listen(0, '127.0.0.1');
await new Promise((r) => srv.once('listening', r));

let wsUrl;
for (let i = 0; i < 60 && !wsUrl; i++) {
  const f = join(profile, 'DevToolsActivePort');
  if (existsSync(f)) { const [port, path] = readFileSync(f, 'utf8').trim().split('\n'); wsUrl = `ws://127.0.0.1:${port}${path}`; } else await sleep(250);
}
const ws = new WebSocket(wsUrl);
await new Promise((r) => { ws.onopen = r; });
let id = 0; const pend = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { const p = pend.get(m.id); pend.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); } };
const send = (method, params = {}, sessionId) => new Promise((res, rej) => { const i = ++id; pend.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params, sessionId })); });
const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
await send('Emulation.setDeviceMetricsOverride', { width: +W, height: +H, deviceScaleFactor: 1, mobile: false }, sessionId);
await send('Page.navigate', { url: `http://127.0.0.1:${srv.address().port}/${page}` }, sessionId);
await sleep(ext ? 6000 : 2000);
const { data } = await send('Page.captureScreenshot', { format: 'png' }, sessionId);
writeFileSync(out, Buffer.from(data, 'base64'));
const n = ext ? (await send('Runtime.evaluate', { returnByValue: true, expression: 'document.querySelectorAll("[data-ad-to-art]").length' }, sessionId)).result.value : '-';
console.log(`wrote ${out} slots replaced: ${n}`);
await done(0);
