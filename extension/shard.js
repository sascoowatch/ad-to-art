// Which of the 256 per-site rule files holds a domain. FNV-1a; build and content script both use this one copy.
function shardOf(domain) {
  let h = 2166136261;
  for (let i = 0; i < domain.length; i++) { h ^= domain.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) % 256;
}

if (typeof module !== 'undefined') module.exports = { shardOf };
