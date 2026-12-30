// node toggle-test.mjs <msedge.exe> <extensionDir>: the per-site off switch must stop replacement and restore it when cleared.
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import http from 'node:http';

const [browser, extArg] = process.argv.slice(2);
const extDir = (await import("node:path")).resolve(extArg);
const EXT_ID = 'jpjaeohgpocjfnkaohnllpofjnhbflpi'; // path-derived id of the unpacked extension (seen in earlier runs)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const profile = mkdtempSync(join(tmpdir(), 'ad-to-art-profile-'));
const child = spawn(browser, [`--user-data-dir=${profile}`, '--remote-debugging-port=0', '--headless=new', '--no-first-run',
  `--disable-extensions-except=${extDir}`, `--load-extension=${extDir}`, 'about:blank'], { stdio: 'ignore' });
const done = async (code) => { try { child.kill(); } catch {} await sleep(500); try { rmSync(profile, { recursive: true, force: true }); } catch {} process.exit(code); };
setTimeout(() => { console.error('timeout'); done(3); }, 50000);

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

async function open(url) {
  const { targetId } = await send('Target.createTarget', { url });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  return { targetId, ev: async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId)).result.value };
}

const srv = http.createServer((q, r) => { r.setHeader('Content-Type', 'text/html'); r.end('<!doctype html><div id="ad_banner" style="width:300px;height:250px">ad</div>'); }).listen(0, '127.0.0.1');
await new Promise((r) => srv.once('listening', r));
const page = `http://127.0.0.1:${srv.address().port}/`;
const boxes = async () => { const t = await open(page); await sleep(2000); const n = await t.ev("document.querySelectorAll('[data-ad-to-art]').length"); await send('Target.closeTarget', { targetId: t.targetId }); return n; };

const results = {};
results.initiallyOn = await boxes();
const popup = await open(`chrome-extension://${EXT_ID}/popup.html`);
await sleep(1500);
results.popupText = await popup.ev("document.getElementById('state').textContent"); // popup JS ran (no http tab, so it says so)
await popup.ev("chrome.storage.local.set({ disabled: ['127.0.0.1'] })");
results.afterDisable = await boxes();
await popup.ev("chrome.storage.local.set({ disabled: [] })");
results.afterEnable = await boxes();
console.log(JSON.stringify(results));
const ok = results.initiallyOn > 0 && results.afterDisable === 0 && results.afterEnable > 0 && /web pages only/.test(results.popupText);
console.log(ok ? 'toggle: PASS' : 'toggle: FAIL');
srv.close();
await done(ok ? 0 : 1);
