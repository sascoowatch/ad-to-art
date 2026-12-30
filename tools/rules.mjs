// Turns EasyList text into: generic selectors, plus per-domain add/except lists split into 256 shards.
import { createRequire } from 'node:module';

const { shardOf } = createRequire(import.meta.url)('../extension/shard.js');

// Procedural/extended syntax a plain querySelector cannot run. Everything else is kept; the content script
// drops whatever the browser rejects.
const PROCEDURAL = /:(has-text|-abp-[a-z-]+|xpath|matches-[a-z-]+|upward|remove|style|contains|min-text-length|watch-attr|others|nth-ancestor|if|if-not)\(/;

export function parseRules(txt) {
  const generic = new Set();
  const genericExcept = new Set();
  const shards = Array.from({ length: 256 }, () => ({}));
  const entry = (d) => (shards[shardOf(d)][d] ??= { add: [], except: [] });

  for (const raw of txt.split('\n')) {
    const line = raw.trim();
    if (line.startsWith('!')) continue;
    const m = line.match(/^([^#\s]*)(##|#@#)(.+)$/);
    if (!m) continue;
    const [, doms, op, sel] = m;
    if (sel.startsWith('+js') || /[{}]/.test(sel) || PROCEDURAL.test(sel)) continue;
    const positive = doms.split(',').filter((d) => d && !d.startsWith('~'));
    if (doms && !positive.length) continue; // shortcut: "everywhere except X" rules are skipped; add if a site needs it
    if (!doms) (op === '##' ? generic : genericExcept).add(sel);
    else for (const d of positive) entry(d)[op === '##' ? 'add' : 'except'].push(sel);
  }
  return { generic: [...generic].filter((s) => !genericExcept.has(s)), shards };
}
