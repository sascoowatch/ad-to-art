// Usage: node live-test.mjs <browser.exe> <ext|base> <outDir> <extensionDir> url1 url2 ...
// Launches a throwaway-profile browser (optionally with the unpacked extension), visits each URL in parallel,
// and prints per-site metrics as JSON. Needs Node 22+ (global WebSocket).
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import http from 'node:http';

const [browser, mode, outDir, extArg, ...sites] = process.argv.slice(2);
const extDir = (await import("node:path")).resolve(extArg);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36';
mkdirSync(outDir, { recursive: true });
const watchdog = setTimeout(() => { console.error('watchdog: giving up'); cleanup().then(() => process.exit(3)); }, 80000);

const profile = mkdtempSync(join(tmpdir(), 'ad-to-art-profile-'));
const args = [`--user-data-dir=${profile}`, '--remote-debugging-port=0', '--headless=new', '--no-first-run',
  '--no-default-browser-check', '--mute-audio', '--window-size=1366,900', '--disable-background-networking'];
if (mode === 'ext') args.push(`--disable-extensions-except=${extDir}`, `--load-extension=${extDir}`,
  '--disable-features=DisableLoadExtensionCommandLineSwitch');
if (process.env.LOADCDP) args.push('--enable-unsafe-extension-debugging');
args.push('about:blank');
const child = spawn(browser, args, { stdio: 'ignore' });

async function cleanup() {
  try { child.kill(); } catch {}
  await sleep(500);
  try { rmSync(profile, { recursive: true, force: true }); } catch {}
}

// Chrome writes the chosen debugging port and websocket path to DevToolsActivePort.
let wsUrl;
for (let i = 0; i < 60 && !wsUrl; i++) {
  const f = join(profile, 'DevToolsActivePort');
  if (existsSync(f)) { const [port, path] = readFileSync(f, 'utf8').trim().split('\n'); wsUrl = `ws://127.0.0.1:${port}${path}`; }
  else await sleep(250);
}
if (!wsUrl) { console.error('browser did not start'); await cleanup(); process.exit(1); }

const ws = new WebSocket(wsUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let id = 0; const pend = new Map();
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pend.has(m.id)) { const { res, rej } = pend.get(m.id); pend.delete(m.id); m.error ? rej(new Error(m.error.message)) : res(m.result); }
};
const send = (method, params = {}, sessionId) => new Promise((res, rej) => {
  const i = ++id; pend.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params, sessionId }));
});

const METRICS = `(() => {
  const vis = (e) => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
    return r.width >= 100 && r.height >= 50 && cs.display !== 'none' && cs.visibility !== 'hidden'; };
  const desc = (e) => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') +
    (typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\\s+/).slice(0, 2).join('.') : '');
  const replaced = [...document.querySelectorAll('[data-ad-to-art-hidden]')].map((e) => {
    const b = e.previousElementSibling;
    return { d: desc(e), w: parseInt(b && b.style.width) || 0, h: parseInt(b && b.style.height) || 0,
      text: e.textContent.trim().length, links: e.querySelectorAll('a').length, imgs: e.querySelectorAll('img').length,
      sample: e.textContent.trim().replace(/\\s+/g, ' ').slice(0, 60) };
  });
  const sig = /doubleclick|googlesyndication|googleadservices|adservice|amazon-adsystem|taboola|outbrain|criteo|adnxs|pubmatic|rubiconproject|openx|smartadserver|teads|adsrvr|safeframe/i;
  const missed = [...document.querySelectorAll('iframe,ins,div,aside')].filter((e) =>
    !e.closest('[data-ad-to-art],[data-ad-to-art-hidden]') && vis(e) &&
    (sig.test(e.src || '') || /google_ads|adsbygoogle|div-gpt-ad|google_ads_iframe/i.test(e.id + ' ' + e.className) || e.hasAttribute('data-google-query-id')) &&
    !(e.tagName === 'DIV' && e.querySelector('iframe,ins'))) // report the innermost ad element only
    .map((e) => ({ d: desc(e), w: Math.round(e.getBoundingClientRect().width), h: Math.round(e.getBoundingClientRect().height), src: (e.src || '').slice(0, 70) }));
  const pack = performance.getEntriesByType('resource').filter((r) => r.name.includes('/pack/') && r.name.startsWith('chrome-extension://'));
  return { boxes: document.querySelectorAll('[data-ad-to-art]').length, packRequests: pack.length,
    packFailed: pack.filter((r) => r.transferSize === 0 && r.decodedBodySize === 0).length,
    scrollHeight: document.documentElement.scrollHeight, hOverflow: document.documentElement.scrollWidth > innerWidth + 1,
    overflowers: [...document.body.querySelectorAll('*')].filter((e) => !e.closest('[data-ad-to-art-hidden]') && e.getBoundingClientRect().right > innerWidth + 1 && e.getBoundingClientRect().width > 0).slice(0, 5).map((e) => ({ d: desc(e), right: Math.round(e.getBoundingClientRect().right), w: Math.round(e.getBoundingClientRect().width), boxChild: !!e.closest('[data-ad-to-art]') || e.hasAttribute('data-ad-to-art') })),
    slots: [...document.querySelectorAll('[data-ad-to-art],[data-ad-to-art-hidden]')]
      .filter((e) => !(e.hasAttribute('data-ad-to-art') && e.nextElementSibling && e.nextElementSibling.hasAttribute('data-ad-to-art-hidden')))
      .map((e) => { const hid = e.hasAttribute('data-ad-to-art-hidden'); const r = (hid ? e.previousElementSibling : e).getBoundingClientRect();
        return { sig: e.getAttribute('data-ad-to-art') || e.getAttribute('data-ad-to-art-hidden'), d: desc(e), w: Math.round(r.width), h: Math.round(r.height),
          text: e.textContent.trim().replace(/\\s+/g, ' ').slice(0, 70), html: e.outerHTML.slice(0, 150) }; }),
    replaced, missed, title: document.title.slice(0, 50) };
})()`;

async function visit(url, label) {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const s = (m, p) => send(m, p, sessionId);
  await s('Page.enable');
  await s('Emulation.setDeviceMetricsOverride', { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false });
  await s('Network.setUserAgentOverride', { userAgent: UA });
  await s('Page.navigate', { url });
  await sleep(label === 'sanity' ? 2500 : 10000);
  if (!process.env.NOSCROLL) await s('Runtime.evaluate', { expression: '(async()=>{for(let y=0;y<4;y++){scrollBy(0,innerHeight*0.8);await new Promise(r=>setTimeout(r,600))}scrollTo(0,0)})()', awaitPromise: true });
  await sleep(label === 'sanity' ? 500 : 4000);
  const { result } = await s('Runtime.evaluate', { expression: METRICS, returnByValue: true });
  if (process.env.PROBE) console.log('PROBE', label, JSON.stringify((await s('Runtime.evaluate', { expression: process.env.PROBE, returnByValue: true })).result.value));
  const shot = async (name) => {
    const { data } = await s('Page.captureScreenshot', { format: 'jpeg', quality: 55 });
    writeFileSync(join(outDir, `${mode}-${label}-${name}.jpg`), Buffer.from(data, 'base64'));
  };
  if (label !== 'sanity') {
    await shot('top');
    if (mode === 'ext') {
      const n = Math.min(3, result.value.slots.filter((x) => x.sig !== 'list').length);
      for (let i = 0; i < n; i++) {
        // Clip by page coordinates so a scroll-locked page or a consent modal cannot hide the slot.
        const clip = (await s('Runtime.evaluate', { returnByValue: true, expression: `(()=>{const r=[...document.querySelectorAll('[data-ad-to-art]:not([data-ad-to-art="list"])')][${i}].getBoundingClientRect();return {x:r.left+scrollX,y:r.top+scrollY,width:r.width,height:r.height,scale:1}})()` })).result.value;
        const { data } = await s('Page.captureScreenshot', { format: 'jpeg', quality: 55, captureBeyondViewport: true, clip });
        writeFileSync(join(outDir, `${mode}-${label}-h${i}.jpg`), Buffer.from(data, 'base64'));
      }
    }
    if (mode === 'ext' && result.value.boxes) {
      await s('Runtime.evaluate', { expression: "document.querySelector('[data-ad-to-art]').scrollIntoView({block:'center'})" });
      await sleep(600); await shot('box');
    }
  }
  await send('Target.closeTarget', { targetId }).catch(() => {});
  return result.value;
}

if (process.env.LOADCDP) {
  try { console.log('loadUnpacked', JSON.stringify(await send('Extensions.loadUnpacked', { path: extDir.replace(/\//g, '\\') }))); }
  catch (e) { console.log('loadUnpacked failed:', e.message); }
  await sleep(3000);
}
if (mode === 'ext') { // prove the extension really loaded before trusting any site numbers
  const srv = http.createServer((q, r) => { r.setHeader('Content-Type', 'text/html');
    r.end('<!doctype html><div id="ad_banner" style="width:300px;height:250px;background:#fc0">ad</div>'); }).listen(0, '127.0.0.1');
  await sleep(200);
  const sanity = await visit(`http://127.0.0.1:${srv.address().port}/`, 'sanity');
  srv.close();
  console.log('SANITY', JSON.stringify({ boxes: sanity.boxes, packRequests: sanity.packRequests, packFailed: sanity.packFailed }));
  if (!sanity.boxes) { console.error('EXTENSION DID NOT LOAD'); await cleanup(); process.exit(2); }
}

const results = await Promise.all(sites.map(async (u) => {
  const label = new URL(u).hostname.replace(/^www\./, '').replace(/\./g, '_');
  try { return { site: u, ...(await visit(u, label)) }; } catch (e) { return { site: u, error: e.message }; }
}));
writeFileSync(join(outDir, `${mode}-results.json`), JSON.stringify(results, null, 1));
console.log('DONE', mode, results.length);
clearTimeout(watchdog);
await send('Browser.close').catch(() => {});
await cleanup();
process.exit(0);
