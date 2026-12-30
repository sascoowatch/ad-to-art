const assert = require('node:assert');
const { pickArt } = require('../extension/pick.js');

const pack = [
  { file: 'wide', w: 1600, h: 400 },
  { file: 'square', w: 800, h: 800 },
  { file: 'tall', w: 400, h: 1200 },
  { file: 'land', w: 1200, h: 800 },
];
const first = () => 0;

assert.strictEqual(pickArt([], 300, 250), null);
assert.strictEqual(pickArt(pack, 728, 90, first).file, 'wide'); // leaderboard -> widest
assert.strictEqual(pickArt(pack, 160, 600, first).file, 'tall'); // skyscraper -> tallest
assert.strictEqual(pickArt(pack, 300, 250, first).file, 'square'); // 1.2:1 is closer to 1:1 than to 3:2
assert.strictEqual(pickArt(pack, 450, 300, first).file, 'land'); // exactly 3:2
assert.strictEqual(pickArt(pack, 300, 300, first).file, 'square');
const seen = new Set(Array.from({ length: 200 }, () => pickArt(pack, 300, 250).file));
assert.ok([...seen].every((f) => pack.some((a) => a.file === f)));
console.log('pick: all assertions passed');

const { isReligious } = require('../extension/pick.js');
assert.ok(isReligious({ title: 'Virgin and Child with Four Angels' }));
assert.ok(isReligious({ title: 'Saint Lucy and Her Mother' }));
assert.ok(!isReligious({ title: 'Piazza San Marco' }));
