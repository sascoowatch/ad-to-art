// node welcome-test.mjs <chrome.exe> <extensionDir>: a fresh profile must open welcome.html once, fully rendered.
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

const targets = async () => (await send('Target.getTargets')).targetInfos.filter((t) => t.url.endsWith('/welcome.html'));
await sleep(3000);
const found = await targets();
console.log('welcome tabs on fresh install:', found.length, found.map((t) => t.url));
let ok = found.length === 1 && found[0].url.startsWith(`chrome-extension://${EXT_ID}/`);
if (ok) {
  const s = (await send('Target.attachToTarget', { targetId: found[0].targetId, flatten: true })).sessionId;
  await sleep(1500);
  const ev = async (e) => (await send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true }, s)).result.value;
  const r = await ev("({title:document.title,imgs:[...document.images].filter(i=>i.naturalWidth>0).length,wall:document.querySelectorAll('#wall figure').length,hero:!!document.getElementById('hero').style.backgroundImage,mail:document.querySelector('a[href^=mailto]').href,bmc:document.querySelector('a.coffee').href})");
  console.log(JSON.stringify(r));
  ok = r.wall === 3 && r.hero && r.imgs >= 4 && r.mail === 'mailto:shahzadysas@gmail.com' && r.bmc === 'https://buymeacoffee.com/shahsas';
}
console.log(ok ? 'welcome: PASS' : 'welcome: FAIL');
await done(ok ? 0 : 1);
