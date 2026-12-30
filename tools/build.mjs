// Builds extension/pack/* (public-domain paintings from the Met and the Rijksmuseum) plus extension/selectors.js and extension/rules/* (EasyList).
// Usage: node tools/build.mjs [paintingsPerMuseum=40]   |   node tools/build.mjs --rules-only
import { mkdir, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { publicImageId } from './rights.mjs';
import { parseRules } from './rules.mjs';

const OUT = new URL('../extension/', import.meta.url);
const TMP = new URL('pack.tmp/', OUT);
const RULES_ONLY = process.argv.includes('--rules-only');
const WIDE_ONLY = process.argv.includes('--wide-only'); // add just the wide works to the existing pack
const N = Number(process.argv.slice(2).find((a) => /^\d+$/.test(a)) ?? 40);
// Works kept out of the pack (nudity, violence), by pack file name. Add to this list instead of editing the pack by hand.
const EXCLUDE = new Set([
  'met-435831', // The Birth of Venus: full nude
  'met-436127', // Woman Bathing in a Shallow Tub: nude
  'met-436071', // Saint Reparata Tortured with Red-Hot Irons: torture
  'met-436078', // Charity: exposed breast, nursing scene
  'rijks-200107790', // De kruisiging: crucifixion
  'rijks-200106864', // Man met een vrouw op schoot: intimate couple
]);
const headers = { 'User-Agent': 'ad-to-art-pack-builder' };

async function get(url, kind = 'json') {
  let r;
  for (let attempt = 0; attempt < 4; attempt++) {
    r = await fetch(url, { headers, signal: AbortSignal.timeout(20000) });
    if (![403, 429, 500, 502, 503].includes(r.status)) break;
    await new Promise((ok) => setTimeout(ok, 1000 * 2 ** attempt)); // the Met answers 403 when hit too fast
  }
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return kind === 'json' ? r.json() : kind === 'text' ? r.text() : Buffer.from(await r.arrayBuffer());
}

// Runs work() over ids with a small pool and stops once n results are in.
async function collect(ids, n, work, conc = 8) {
  const out = [];
  let i = 0;
  await Promise.all(Array.from({ length: conc }, async () => {
    while (out.length < n && i < ids.length) {
      const id = ids[i++];
      try { const r = await work(id); if (r && out.length < n) out.push(r); }
      catch (e) { console.warn('skip', id, e.message); }
    }
  }));
  return out;
}

// Pixel size from the JPEG header (first SOFn marker).
function jpegSize(b) {
  for (let i = 2; i + 9 < b.length;) {
    if (b[i] !== 0xff) { i++; continue; }
    const m = b[i + 1];
    if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) };
    i += 2 + b.readUInt16BE(i + 2);
  }
  return null;
}

let DEST = TMP;
const save = (file, buf) => writeFile(new URL(file, DEST), buf);

async function met() {
  const MET = 'https://collectionapi.metmuseum.org/public/collection/v1';
  // shortcut: /v1.1/search returned nothing in testing, so walk European Paintings (dept 11) by ID and keep every 7th for variety.
  const { objectIDs } = await get(`${MET}/objects?departmentIds=11`);
  return collect(objectIDs.filter((_, i) => i % 7 === 0), N, async (id) => {
    const o = await get(`${MET}/objects/${id}`);
    if (!o.isPublicDomain || !o.primaryImageSmall || EXCLUDE.has(`met-${id}`)) return null;
    const buf = await get(o.primaryImageSmall, 'buf');
    const d = jpegSize(buf);
    if (!d) return null;
    const file = `met-${id}.jpg`;
    await save(file, buf);
    return { file, ...d, title: o.title, artist: o.artistDisplayName || 'Unknown artist', date: o.objectDate, museum: 'The Metropolitan Museum of Art', url: o.objectURL, licence: 'CC0' };
  }, 4); // 8 parallel requests got 403s on back-to-back runs
}

// Panoramic public-domain Met works (handscrolls, 3:1 to 9:1) for banner slots no ordinary painting fits. Hand-picked IDs;
// each is still checked for public domain and for a wide ratio. Full-size images (0.3-1 MB), as the small ones are only ~600px wide.
const WIDE_MET = [36011, 45674, 737790, 45683, 40508, 931206, 670983];
async function wide() {
  const MET = 'https://collectionapi.metmuseum.org/public/collection/v1';
  const out = [];
  for (const id of WIDE_MET) { // one at a time: the Met throttles
    try {
      const o = await get(`${MET}/objects/${id}`);
      if (!o.isPublicDomain || !o.primaryImage) continue;
      const buf = await get(o.primaryImage, 'buf');
      const d = jpegSize(buf);
      if (!d || d.w / d.h < 3) continue;
      const file = `met-wide-${id}.jpg`;
      await save(file, buf);
      out.push({ file, ...d, title: o.title, artist: o.artistDisplayName || 'Unknown artist', date: o.objectDate, museum: 'The Metropolitan Museum of Art', url: o.objectURL, licence: 'CC0' });
    } catch (e) { console.warn('skip wide', id, e.message); }
  }
  return out;
}

async function rijks() {
  const ids = [];
  let page = 'https://data.rijksmuseum.nl/search/collection?type=painting&imageAvailable=true';
  for (let p = 0; p < 3 && page; p++) {
    const j = await get(page);
    ids.push(...j.orderedItems.map((x) => x.id));
    page = j.next?.id;
  }
  return collect(ids, N, async (id) => {
    const o = await get(`${id}?_profile=la-framed`);
    const img = publicImageId(o);
    if (!img || EXCLUDE.has(`rijks-${id.split('/').pop()}`)) return null;
    const buf = await get(`https://iiif.micr.io/${img}/full/!800,800/0/default.jpg`, 'buf');
    const d = jpegSize(buf);
    if (!d) return null;
    const file = `rijks-${id.split('/').pop()}.jpg`;
    await save(file, buf);
    const notation = [o.produced_by?.part?.[0]?.carried_out_by?.[0]?.notation].flat().filter(Boolean);
    const maker = notation.find((n) => n['@language'] === 'en')?.['@value']
      ?? o.produced_by?.referred_to_by?.[0]?.content ?? 'Unknown artist';
    return {
      file, ...d,
      title: o.identified_by?.find((x) => x.type === 'Name')?.content ?? 'Untitled',
      artist: maker,
      date: o.produced_by?.timespan?.identified_by?.[0]?.content ?? '',
      museum: 'Rijksmuseum', url: id, licence: 'CC0 / Public Domain Mark',
    };
  });
}

const easylist = async () => parseRules(await get('https://easylist.to/easylist/easylist.txt', 'text'));

async function installRules({ generic, shards }) {
  const dir = new URL('rules.tmp/', OUT);
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  await Promise.all(shards.map((sh, n) => writeFile(new URL(`${n}.json`, dir), JSON.stringify(sh))));
  await rm(new URL('rules/', OUT), { recursive: true, force: true });
  await rename(dir, new URL('rules/', OUT));
  await writeFile(new URL('selectors.js', OUT), `// Generated from EasyList (https://easylist.to/), GPLv3+ / CC BY-SA 3.0+. See NOTICE.md.\nglobalThis.AD_SELECTORS=${JSON.stringify(generic)};\n`);
  const domains = shards.reduce((n, sh) => n + Object.keys(sh).length, 0);
  return `generic=${generic.length} domains=${domains}`;
}

if (RULES_ONLY) {
  console.log(await installRules(await easylist()));
  process.exit(0);
}

if (WIDE_ONLY) {
  DEST = new URL('pack/', OUT);
  const w = await wide();
  if (w.length < Math.ceil(WIDE_MET.length / 2)) throw new Error(`only ${w.length} wide works fetched, pack unchanged; the Met throttles (HTTP 403), wait and re-run.`);
  const text = (await import('node:fs')).readFileSync(new URL('manifest.js', DEST), 'utf8');
  const old = JSON.parse(text.slice(text.indexOf('['), text.lastIndexOf(']') + 1)).filter((a) => !a.file.startsWith('met-wide-'));
  await writeFile(new URL('manifest.js', DEST), `globalThis.ART_PACK=${JSON.stringify([...old, ...w])};\n`);
  console.log(`pack now ${old.length} + ${w.length} wide`);
  process.exit(0);
}

// The old pack is replaced only by a complete new one.
await rm(TMP, { recursive: true, force: true });
await mkdir(TMP, { recursive: true });
try {
  const [m, r, el] = await Promise.all([met(), rijks(), easylist()]);
  const wd = await wide();
  const min = Math.ceil(N * 0.75);
  if (m.length < min || r.length < min || !el.generic.length) {
    throw new Error(`build failed, old pack kept: met=${m.length} rijks=${r.length} (need ${min} each) selectors=${el.generic.length}. The Met throttles (HTTP 403); wait a few minutes and re-run.`);
  }
  // Parallel downloads can save a few images after the quota is full; drop those so they are not packaged.
  const keep = new Set([...m, ...r, ...wd].map((a) => a.file));
  for (const f of await readdir(TMP)) if (f.endsWith('.jpg') && !keep.has(f)) await rm(new URL(f, TMP));
  await writeFile(new URL('manifest.js', TMP), `globalThis.ART_PACK=${JSON.stringify([...m, ...r, ...wd])};\n`);
  await rm(new URL('pack/', OUT), { recursive: true, force: true });
  await rename(TMP, new URL('pack/', OUT));
  console.log(`met=${m.length} rijks=${r.length} wide=${wd.length} ${await installRules(el)}`);
} finally {
  await rm(TMP, { recursive: true, force: true });
}
