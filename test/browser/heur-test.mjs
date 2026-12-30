// node heur-test.mjs <browser.exe> <extensionDir>: heuristic positives get replaced, decoys must not be.
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import http from 'node:http';

const [browser, extArg] = process.argv.slice(2);
const extDir = (await import("node:path")).resolve(extArg);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const profile = mkdtempSync(join(tmpdir(), 'ad-to-art-profile-'));
const child = spawn(browser, [`--user-data-dir=${profile}`, '--remote-debugging-port=0', '--headless=new', '--no-first-run', '--host-resolver-rules=MAP googleads.g.doubleclick.net 127.0.0.1',
  `--disable-extensions-except=${extDir}`, `--load-extension=${extDir}`, 'about:blank'], { stdio: 'ignore' });
const done = async (code) => { try { child.kill(); } catch {} await sleep(500); try { rmSync(profile, { recursive: true, force: true }); } catch {} process.exit(code); };
setTimeout(() => { console.error('timeout'); done(3); }, 50000);

const html = `<!doctype html><meta charset=utf-8><body style="width:900px">
<section id=c1><div><div>Advertisement</div><div style="width:300px;height:250px"></div></div></section>
<section id=c2><div>Sponsored</div><iframe id="google_ads_iframe_1" srcdoc="<p>x</p>" style="width:300px;height:250px;border:0"></iframe></section>
<section id=c3><div>Sponsored</div><h3>Council approves new park after ten years</h3><img style="width:300px;height:200px" alt=""></section>
<section id=c4><p>Advertisement</p></section>
<section id=c5><div style="width:300px;height:250px">AD</div></section>
<section id=c6><div>Advertisement</div><article style="width:300px;height:250px"></article></section>
<section id=c7><iframe id="frame7" src="http://googleads.g.doubleclick.net:__PORT__/ad" style="width:300px;height:250px;border:0"></iframe></section>
<section id=c10><iframe id="google_ads_iframe_2" srcdoc="<p>y</p>" style="width:300px;height:250px;border:0"></iframe></section>
<section id=c8><iframe id="video-embed" srcdoc="<p>z</p>" style="width:300px;height:250px;border:0"></iframe></section>
<section id=c11><div style="min-height:250px"></div></section>
<section id=c12 style="display:flex"><div style="width:400px"></div><div style="width:300px;height:250px">sidebar text</div></section>
<section id=c13><div style="position:absolute;top:3000px;left:0;width:400px;height:250px"></div></section>
<section id=c14><div style="min-height:40px"></div></section>
<section id=c15><div id=fill style="min-height:250px"></div></section>
<section id=c16><div style="min-height:250px;background-image:linear-gradient(red,blue)"></div></section>
<section id=c17><div style="min-height:100px"></div></section>
<section id=c18><div style="min-height:250px"><iframe srcdoc="<p>v</p>" style="width:300px;height:200px;border:0"></iframe></div></section>
<script>setTimeout(() => { document.getElementById('fill').textContent = 'content arrived'; }, 5000);</script>
<section id=c9><div>Sponsored</div><div style="width:300px;height:250px"><a href="/story">Read our sponsored story</a></div></section>`;
const expect = { c1: 'label', c2: 'any', c3: null, c4: null, c5: null, c6: null, c7: 'iframe', c8: null, c9: null, c10: 'any', c11: 'empty', c12: null, c13: null, c14: null, c15: null, c16: null, c17: null, c18: null };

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

const srv = http.createServer((q, r) => { r.setHeader('Content-Type', 'text/html'); r.end(html.replaceAll('__PORT__', srv.address().port)); }).listen(0, '127.0.0.1');
await new Promise((r) => srv.once('listening', r));
const { targetId } = await send('Target.createTarget', { url: `http://127.0.0.1:${srv.address().port}/` });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
await sleep(12000);
const got = (await send('Runtime.evaluate', { returnByValue: true, expression: `Object.fromEntries([...document.querySelectorAll('section')].map(s => {
  const e = s.matches('[data-ad-to-art]') ? s : s.querySelector('[data-ad-to-art]'); return [s.id, e ? e.getAttribute('data-ad-to-art') : null]; }))` }, sessionId)).result.value;
let bad = 0;
for (const [k, want] of Object.entries(expect)) {
  const ok = want === 'any' ? got[k] !== null : got[k] === want;
  if (!ok) bad++;
  console.log(k, 'expected', want, 'got', got[k], ok ? 'ok' : 'WRONG');
}
console.log(bad ? `heuristic DOM test: FAIL (${bad} wrong)` : 'heuristic DOM test: PASS');
srv.close();
await done(bad ? 1 : 0);
