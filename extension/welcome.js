// Random landscape-ish paintings from the bundled pack: a bright one for the hero, three for the wall.
const art = ART_PACK.filter(a => a.w / a.h > 1.3 && a.w / a.h < 2.5 && a.w >= 500)
  .sort(() => Math.random() - 0.5);
const credit = a => {
  const c = document.createElement('span');
  const l = document.createElement('a'); l.href = a.url; l.target = '_blank'; l.rel = 'noopener'; l.textContent = a.title;
  c.append(l, ` · ${a.artist}${a.date ? ', ' + a.date : ''}`); return c;
};
const load = a => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = 'pack/' + a.file; });
const lum = i => { // mean brightness on a 16x16 thumbnail
  const c = document.createElement('canvas'); c.width = c.height = 16;
  const x = c.getContext('2d'); x.drawImage(i, 0, 0, 16, 16);
  const d = x.getImageData(0, 0, 16, 16).data; let t = 0;
  for (let k = 0; k < d.length; k += 4) t += d[k] * .3 + d[k + 1] * .59 + d[k + 2] * .11;
  return t / 256;
};

(async () => {
  const cand = art.slice(0, 8);
  const imgs = await Promise.all(cand.map(load));
  const scored = cand.map((a, k) => ({ a, v: imgs[k] ? lum(imgs[k]) : -1 })).sort((p, q) => q.v - p.v);
  const hero = scored[0].a, wall = art.filter(a => a !== hero).slice(0, 3);
  document.getElementById('hero').style.backgroundImage = `url(pack/${hero.file})`;
  document.getElementById('herocredit').replaceChildren(credit(hero));
  document.getElementById('wall').replaceChildren(...wall.map(a => {
    const f = document.createElement('figure'); f.className = 'reveal';
    const img = new Image(); img.src = 'pack/' + a.file; img.alt = a.title;
    const c = document.createElement('figcaption'); c.append(credit(a));
    f.append(img, c); return f;
  }));
  const io = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && (e.target.classList.add('in'), io.unobserve(e.target))));
  document.querySelectorAll('.reveal').forEach(el => io.observe(el));
})();
