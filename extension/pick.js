// Closest aspect ratio wins; a random pick among the 5 closest stops one slot always showing the same painting.
function pickArt(pack, w, h, rand = Math.random) {
  if (!pack.length) return null;
  const t = Math.log(w / h);
  const ranked = pack
    .map((a) => [Math.abs(Math.log(a.w / a.h) - t), a])
    .sort((x, y) => x[0] - y[0])
    .slice(0, 5);
  return ranked[Math.floor(rand() * ranked.length)][1];
}

// Titles of religious works, for the popup's "hide religious art" switch.
const RELIGIOUS = /\b(saint|sint|virgin|madonna|christ|holy|heilig|angels?|crucifi\w*|annunciation|nativity|adoration|apostles?|magi)\b/i;
const isReligious = (a) => RELIGIOUS.test(a.title);

if (typeof module !== 'undefined') module.exports = { pickArt, isReligious };
