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

if (typeof module !== 'undefined') module.exports = { pickArt };
