// node layout.mjs <msedge.exe> <extensionDir>: page geometry must match with and without the extension.
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import http from 'node:http';
const [browser, extArg] = process.argv.slice(2);
const extDir = (await import("node:path")).resolve(extArg);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PAGE = `<!doctype html><style>body{margin:8px;font:14px sans-serif}.row{display:flex;gap:8px;margin:8px 0}.fill{background:#fc0}
#top-ad::before{content:"";display:block;height:90px}#top-ad>div{margin-top:-90px}.sib{background:#9cf}.grid{display:grid;grid-template-columns:auto 1fr;gap:8px}</style>
<div class="row"><div id="ad_banner" class="fill" style="width:300px;height:250px"></div><div class="sib m" style="flex:1">next to fixed slot</div></div>
<div class="row"><div id="top-ad" class="fill"><div style="width:728px;height:90px">content-sized slot</div></div><div class="sib m">sib</div></div>
<div class="grid"><div id="sidebar-ad" class="fill" style="padding:10px;border:2px solid"><div style="width:160px;height:600px">grid ad</div></div><div class="sib m">grid sibling</div></div>
<div class="row" style="overflow:hidden"><div class="m sib" style="flex:1"><div class="sponsored-ad fill" style="height:250px">stretched block</div></div><div class="m sib" style="flex:1">carousel item</div></div>
<div class="row"><ins class="ad-slot fill" style="display:inline-block;width:300px;height:250px"><span>ins ad</span></ins><div class="sib m">sib of ins</div></div>
<div class="row"><div id="ad-top" class="fill" style="position:relative;width:300px"><div id="grow" style="height:250px">refill slot</div></div><div class="sib m">sib</div></div>
<nav id="ad-slot" style="height:100px">nav that looks like an ad</nav>
<p class="m">after</p>
<script>if(!location.search)setTimeout(()=>{const d=document.createElement('div');d.textContent='refill';d.style.height='250px';document.getElementById('ad-top').append(d)},2000);
setInterval(()=>{document.body.dataset.t=Date.now();document.body.append(document.createComment('x'))},50);
setTimeout(()=>{const d=document.createElement('div');d.className='sponsored-ad';d.id='late';d.style.cssText='width:300px;height:250px';d.textContent='late';document.body.append(d)},1000)</script>`;
const srv = http.createServer((q, r) => { r.setHeader('Content-Type', 'text/html; charset=utf-8'); r.end(PAGE); }).listen(0, '127.0.0.1');
await sleep(100);
const url = `http://127.0.0.1:${srv.address().port}/`;

async function run(ext, url) {
  const profile = mkdtempSync(join(tmpdir(), 'ad-to-art-layout-'));
  const args = [`--user-data-dir=${profile}`, '--remote-debugging-port=0', '--headless=new', '--no-first-run', '--window-size=1366,900'];
  if (ext) args.push(`--disable-extensions-except=${extDir}`, `--load-extension=${extDir}`, '--disable-features=DisableLoadExtensionCommandLineSwitch');
  const child = spawn(browser, [...args, 'about:blank'], { stdio: 'ignore' });
  let ws;
  try {
    const f = join(profile, 'DevToolsActivePort');
    for (let i = 0; i < 60 && !existsSync(f); i++) await sleep(250);
    await sleep(1500);
    const [port, path] = readFileSync(f, 'utf8').trim().split('\n');
    ws = new WebSocket(`ws://127.0.0.1:${port}${path}`);
    await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
    let id = 0; const pend = new Map();
    ws.onmessage = (e) => { const m = JSON.parse(e.data); pend.get(m.id)?.(m); };
    const send = (method, params = {}, sessionId) => new Promise((res, rej) => {
      pend.set(++id, (m) => (m.error ? rej(new Error(m.error.message)) : res(m.result)));
      ws.send(JSON.stringify({ id, method, params, sessionId }));
    });
    const { targetId } = await send('Target.createTarget', { url });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    await sleep(4000);
    const { result } = await send('Runtime.evaluate', { returnByValue: true, expression: `({
      geo: [...document.querySelectorAll('.m,#ad_banner,#top-ad,#sidebar-ad,.sponsored-ad,ins,#ad-top,#ad-slot')].map((e) => {
        const r = e.getBoundingClientRect(); return [e.tagName + '#' + e.id + '.' + e.className, r.x, r.y, r.width, r.height].join(' '); }),
      scroll: [document.documentElement.scrollWidth, document.documentElement.scrollHeight],
      done: [...document.querySelectorAll('[data-ad-to-art]')].map((e) => e.id || e.className) })` }, sessionId);
    send('Browser.close').catch(() => {});
    return result.value;
  } finally {
    ws?.close(); child.kill(); await sleep(1000);
    rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
}
const [base, ext] = await Promise.all([run(false, url + '?norefill'), run(true, url)]);
srv.close();
console.log('replaced:', ext.done.join(', '));
console.log('scroll base', base.scroll, 'ext', ext.scroll);
let bad = 0;
base.geo.forEach((g, i) => { const same = g === ext.geo[i]; bad += !same; console.log(same ? 'same' : 'DIFF', g, same ? '' : '=> ' + ext.geo[i]); });
const ok = !bad && String(base.scroll) === String(ext.scroll) && ext.done.length === 7 && base.done.length === 0;
console.log(ok ? 'layout: PASS' : `layout: FAIL (${bad} differ, ${ext.done.length}/7 replaced)`);
process.exit(ok ? 0 : 1);
