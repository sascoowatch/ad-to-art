// node switches-test.mjs <chrome.exe> <extensionDir>: clicks every popup switch and checks the page and storage follow.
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
  return { targetId, sessionId, ev: async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId)).result.value };
}

const ads = Array.from({ length: 40 }, () => '<div id="ad_banner" style="width:300px;height:250px">ad</div>').join('');
const srv = http.createServer((q, r) => { r.setHeader('Content-Type', 'text/html'); r.end(`<!doctype html>${ads}`); }).listen(0, '127.0.0.1');
await new Promise((r) => srv.once('listening', r));
const url = `http://127.0.0.1:${srv.address().port}/`;

const results = {}; const check = (k, v) => { results[k] = v; console.log((v ? 'ok   ' : 'FAIL ') + k); };
const page = await open(url);
await send('Network.enable', {}, page.sessionId);
const packReqs = [];
ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.method === 'Network.requestWillBeSent' && /\/pack\/[^/]+\.jpg/.test(m.params.request.url)) packReqs.push(m.params.request.url.split('/pack/')[1]); });
const boxes = () => page.ev("document.querySelectorAll('[data-ad-to-art]').length");
const reload = async () => { await send('Page.reload', {}, page.sessionId); await sleep(2500); };
await sleep(2500);
check('page starts with art', (await boxes()) > 0);

// Popup in its own tab. CDP tabs are not in chrome.tabs, so stub the tab query (a real popup gets the URL via activeTab)
// and the reload: the stub records storage at reload time (the write must land first) and the test reloads the page itself.
const popup = await open(`chrome-extension://${EXT_ID}/popup.html`);
await sleep(1000);
await popup.ev(`(()=>{window.__reloads=[];chrome.tabs.query=async()=>[{id:1,url:${JSON.stringify(url)}}];
  chrome.tabs.reload=async()=>{window.__reloads.push(await chrome.storage.local.get(null))};
  const s=document.createElement('script');s.src='popup.js?again';document.body.append(s)})()`);
await sleep(1500);
const get = (id) => popup.ev(`document.getElementById('${id}').checked`);
const store = () => popup.ev("chrome.storage.local.get(null)");
check('popup shows host', (await popup.ev("document.getElementById('host').textContent")) === '127.0.0.1');
check('site row visible', (await popup.ev("!document.getElementById('siteRow').hidden")) === true);
check('Running starts on', (await get('enabled')) === true);
check('On this site starts on', (await get('site')) === true);
check('Hide religious starts off', (await get('hideReligious')) === false);

const click = async (id) => { await popup.ev(`document.getElementById('${id}').click()`); await sleep(500); await reload(); };
const lastReload = () => popup.ev('window.__reloads.at(-1)');

await click('enabled');
check('Running off: stored before reload', (await lastReload()).enabled === false);
check('Running off: no art', (await boxes()) === 0);
await click('enabled');
check('Running on: art back', (await boxes()) > 0);

await click('site');
check('Site off: stored before reload', (await lastReload()).disabled?.includes('127.0.0.1') === true);
check('Site off: no art', (await boxes()) === 0);
await click('site');
check('Site on: art back', (await boxes()) > 0 && !(await store()).disabled.includes('127.0.0.1'));

packReqs.length = 0;
await click('hideReligious');
check('Religious on: stored before reload', (await lastReload()).hideReligious === true);
check('Religious off-switch: art still shown', (await boxes()) > 0);
const { isReligious } = (await import('node:module')).createRequire(import.meta.url)('../../extension/pick.js');
globalThis.ART_PACK = undefined; (await import('node:module')).createRequire(import.meta.url)('../../extension/pack/manifest.js');
const rel = new Set(globalThis.ART_PACK.filter(isReligious).map((a) => a.file));
const served = packReqs.filter((f) => !f.includes('?'));
check(`Religious filter: ${served.length} paintings served, none religious`, served.length > 0 && served.every((f) => !rel.has(f)));
await click('hideReligious');
check('Religious on again: stored false', (await store()).hideReligious === false);

// Quit flow
const q = await open(`chrome-extension://${EXT_ID}/quit.html`);
await sleep(800);
check('Quit page shows a painting', (await q.ev("document.getElementById('art').complete && document.getElementById('art').naturalWidth>0")) === true);
await q.ev("document.getElementById('quit').click()"); await sleep(500);
check('Quit anyway: stored enabled=false', (await store()).enabled === false);
check('Quit anyway: paused message shown', (await q.ev("getComputedStyle(document.getElementById('done')).display")) === 'block');
await reload();
check('Quit anyway: page has no art', (await boxes()) === 0);

const failed = Object.entries(results).filter(([, v]) => !v).map(([k]) => k);
console.log(failed.length ? `switches: FAIL (${failed.length})` : 'switches: PASS');
srv.close();
await done(failed.length ? 1 : 0);
