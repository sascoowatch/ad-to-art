import assert from 'node:assert';
import { parseRules } from '../tools/rules.mjs';
import { createRequire } from 'node:module';
const { shardOf } = createRequire(import.meta.url)('../extension/shard.js');

const { generic, shards } = parseRules([
  '! a comment ##.not-a-rule',
  '##.ad-banner',
  '###top-ad',
  '##div:not(.keep)[class*="ad"]',      // standard pseudo-class: kept
  '##a[href^="https://ads.example/"]',  // colon inside a quoted value: kept
  '##.x:has-text(Sponsored)',           // procedural: skipped
  '##+js(set, foo, bar)',               // scriptlet: skipped
  '##.gone',
  '#@#.gone',                           // generic exception removes the generic rule
  'site.com,other.org##.site-ad',
  'site.com#@#.ad-banner',              // per-site exception
  '~skip.com##.only-negated',           // negated-only: skipped
  'site.com#?#.extended',               // extended syntax: not matched
].join('\n'));

assert.deepStrictEqual(generic.sort(), ['#top-ad', '.ad-banner', 'a[href^="https://ads.example/"]', 'div:not(.keep)[class*="ad"]']);
const site = shards[shardOf('site.com')]['site.com'];
assert.deepStrictEqual(site, { add: ['.site-ad'], except: ['.ad-banner'] });
assert.deepStrictEqual(shards[shardOf('other.org')]['other.org'].add, ['.site-ad']);
assert.ok(!JSON.stringify(shards).includes('only-negated'));
assert.ok(!JSON.stringify(shards).includes('extended'));
assert.strictEqual(shardOf('site.com'), shardOf('site.com'));
assert.ok(shards.length === 256 && Array.from({ length: 50 }, (_, i) => shardOf(`d${i}.com`)).every((n) => n >= 0 && n < 256));
console.log('rules: all assertions passed');
