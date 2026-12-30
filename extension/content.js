(async () => {
  const host = location.hostname;
  const chain = []; // host plus its parent domains down to two labels: a.b.c.com -> a.b.c.com, b.c.com, c.com
  for (const p = host.split('.'); p.length >= 2; p.shift()) chain.push(p.join('.'));

  // Per-site off switch (set from the popup).
  const { disabled = [], enabled = true, hideReligious = false } = await chrome.storage.local.get(['disabled', 'enabled', 'hideReligious']);
  if (!enabled || [host, ...chain].some((d) => disabled.includes(d))) return;
  const pack = hideReligious ? ART_PACK.filter((a) => !isReligious(a)) : ART_PACK;

  // Per-site EasyList rules live in 256 small files, so a page loads only the few that cover its domain.
  const shards = await Promise.all([...new Set(chain.map(shardOf))].map(async (n) => {
    try { return await (await fetch(chrome.runtime.getURL(`rules/${n}.json`))).json(); } catch { return {}; }
  }));
  const except = new Set();
  const add = [];
  for (const d of chain) for (const sh of shards) {
    for (const s of sh[d]?.except ?? []) except.add(s);
    add.push(...(sh[d]?.add ?? []));
  }

  // Keep only selectors this browser accepts (some EasyList syntax is not plain CSS).
  const probe = document.createDocumentFragment();
  const valid = [...AD_SELECTORS, ...add].filter((s) => {
    if (except.has(s)) return false;
    try { probe.querySelector(s); return true; } catch { return false; }
  });
  const chunks = [];
  for (let i = 0; i < valid.length; i += 200) chunks.push(valid.slice(i, i + 200).join(','));

  // Returns true if it put art in. sig says which signal found the slot: 'list' (EasyList), 'label', 'iframe' or 'empty'.
  function replace(el, sig = 'list') {
    if (el === document.body || el === document.documentElement) return false;
    if (el.closest('[data-ad-to-art],[data-ad-to-art-hidden]') || el.querySelector('[data-ad-to-art],[data-ad-to-art-hidden]')) return false;
    const r = el.getBoundingClientRect();
    // Guards against a selector hitting a page container: too small, too tall, or holding real content.
    if (r.width < 100 || r.height < 50 || r.height > 700) return false;
    const content = 'main,article,form,video,nav';
    if (el.matches(content) || el.querySelector(content)) return false;
    const a = pickArt(pack, r.width, r.height);
    if (!a) return false;

    const cs = getComputedStyle(el);
    const px = (...p) => p.reduce((n, k) => n + parseFloat(cs[k]), 0);
    const w = r.width - px('paddingLeft', 'paddingRight', 'borderLeftWidth', 'borderRightWidth');
    const h = r.height - px('paddingTop', 'paddingBottom', 'borderTopWidth', 'borderBottomWidth');
    // These cannot show children, so the art goes beside them.
    const sibling = el.matches('iframe,img,embed,object,canvas,input,svg');
    // In an in-flow block slot the art follows the slot's width as it changes; height stays as measured.
    // Anywhere the slot's width comes from its content (flex/grid item, float, positioned, inline) 100% would collapse, so keep pixels.
    const fluid = cs.display === 'block' && cs.float === 'none' && !/^(absolute|fixed)$/.test(cs.position)
      && !/flex|grid/.test(getComputedStyle(el.parentElement ?? el).display);
    const width = !sibling && fluid ? '100%' : `${w}px`;

    const box = document.createElement('div');
    box.style.cssText = `display:block;width:${width};height:${h}px;max-width:100%;overflow:hidden;position:relative;`;
    const root = box.attachShadow({ mode: 'closed' });

    const src = chrome.runtime.getURL('pack/' + a.file);
    const img = document.createElement('img');
    img.src = src;
    img.alt = `${a.title}, ${a.artist}`;
    img.style.cssText = 'width:100%;height:100%;display:block;position:relative;object-fit:cover;';
    // A slot much wider or taller than the painting would show only a thin crop, so show the whole painting
    // centred over a blurred copy of itself instead.
    if (Math.abs(Math.log((a.w / a.h) / (w / h))) > Math.log(2)) {
      const bg = document.createElement('img');
      bg.src = src;
      bg.alt = '';
      bg.setAttribute('aria-hidden', 'true');
      bg.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;filter:blur(14px) brightness(.8);transform:scale(1.1);';
      img.style.objectFit = 'contain';
      root.append(bg);
    }

    // Museum text goes in via textContent only, never innerHTML.
    const credit = document.createElement('a');
    credit.textContent = `${a.title} — ${a.artist}, ${a.date} · ${a.museum}`;
    if (/^https:\/\//.test(a.url)) { credit.href = a.url; credit.target = '_blank'; credit.rel = 'noopener noreferrer'; }
    credit.style.cssText = 'position:absolute;left:0;bottom:0;max-width:100%;box-sizing:border-box;padding:2px 6px;font:11px/1.3 system-ui,sans-serif;color:#fff;background:rgba(0,0,0,.6);text-decoration:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';

    root.append(img, credit);
    if (sibling) {
      box.setAttribute('data-ad-to-art', sig);
      el.before(box);
      el.setAttribute('data-ad-to-art-hidden', sig);
      el.style.setProperty('display', 'none', 'important');
      return true;
    }
    el.setAttribute('data-ad-to-art', sig);
    // A shadow root hides the ad's children, including ones injected later, without removing them.
    try {
      // Ad placeholders drawn with ::before/::after would otherwise stack on top of the art's height.
      const style = document.createElement('style');
      style.textContent = ':host::before,:host::after{content:none!important}';
      el.attachShadow({ mode: 'closed' }).append(style, box);
    }
    catch { el.replaceChildren(box); } // e.g. <ins> cannot host a shadow root
    return true;
  }

  // A short "Advertisement"/"Sponsored" label whose container holds nothing else is an ad slot, even with no list rule.
  function labelSlots() {
    const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (isAdLabel(n.data) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT),
    });
    for (let n; (n = tw.nextNode());) {
      const label = n.data.trim().toLowerCase();
      const up = [];
      // Climb while the label is still the only text, then try the biggest container first (replace() applies the size guards).
      for (let a = n.parentElement; a && a !== document.body && up.length < 4; a = a.parentElement) {
        if (a.innerText.trim().toLowerCase().replace(/[\s:–—-]+$/, '') !== label.replace(/[\s:–—-]+$/, '')) break;
        up.push(a);
      }
      for (const a of up.reverse()) if (replace(a, 'label')) break;
    }
  }

  function adIframes() {
    for (const f of document.querySelectorAll('iframe')) {
      let host = '';
      try { host = new URL(f.src, location.href).hostname; } catch {}
      if (isAdHost(host) || isAdFrameId(f.id)) replace(f, 'iframe');
    }
  }

  // Reserved-but-empty slots (the ad never arrived, e.g. CNET's top box): a roomy block of a standard ad height with no
  // text, media, links or iframes, that reserves its own height (min-height or an inline height; a grid/flex cell merely
  // stretched to a neighbour's height does not count), and is still empty at two scans several seconds apart.
  const pending = new Set();
  function emptySlots(act) {
    const found = [];
    for (const e of document.body.querySelectorAll('*')) {
      if (/^(IMG|A|VIDEO|CANVAS|SVG|PICTURE|IFRAME|INPUT|BUTTON|SELECT|TEXTAREA|AUDIO|OBJECT|EMBED|SCRIPT|STYLE)$/i.test(e.tagName)) continue;
      const r = e.getBoundingClientRect();
      if (r.width < 300 || r.height < 82 || r.height > 608 || ![90, 250, 280, 600].some((h) => Math.abs(r.height - h) <= 8)) continue;
      const cs = getComputedStyle(e);
      if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0' || cs.backgroundImage !== 'none' || /^(absolute|fixed)$/.test(cs.position)) continue;
      if (!(parseFloat(cs.minHeight) >= 80 || e.style.height)) continue;
      if (e.closest('[data-ad-to-art],[data-ad-to-art-hidden]') || found.some((f) => f.contains(e))) continue;
      if (e.querySelector('img,video,canvas,svg,picture,input,button,a[href],iframe,audio,object,embed,select,textarea,[data-ad-to-art],[data-ad-to-art-hidden]')) continue;
      if (e.innerText.trim() !== '') continue;
      found.push(e);
    }
    if (act) for (const e of found) if (pending.has(e)) replace(e, 'empty');
    pending.clear();
    for (const e of found) pending.add(e);
  }

  function run() {
    for (const c of chunks) for (const el of document.querySelectorAll(c)) replace(el);
    labelSlots();
    adIframes();
  }

  run();
  // shortcut: two fixed scans, so a slot that is still empty only after ~9 s, or that appears later, is missed.
  setTimeout(() => emptySlots(false), 3500);
  setTimeout(() => emptySlots(true), 9000);
  let t;
  // Throttle, not debounce: a page that never stops mutating must still be rescanned.
  new MutationObserver(() => { t ??= setTimeout(() => { t = undefined; run(); }, 300); })
    .observe(document.documentElement, { childList: true, subtree: true });
})();
