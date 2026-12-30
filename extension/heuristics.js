// Strong-signal ad detection that does not depend on EasyList. Pure functions so they can be unit-tested in Node.

// Hosts that only serve ads. shortcut: hand-picked, not exhaustive; extend it when a live page shows a miss.
const AD_HOSTS = /(^|\.)(doubleclick\.net|googlesyndication\.com|googleadservices\.com|adservice\.google\.[a-z.]+|2mdn\.net|amazon-adsystem\.com|adnxs\.com|taboola\.com|outbrain\.com|criteo\.(com|net)|pubmatic\.com|rubiconproject\.com|openx\.net|smartadserver\.com|teads\.tv|adsrvr\.org|moatads\.com|flashtalking\.com|advertising\.com)$/i;

// A label whose whole text says "this is an ad". Plain "Ad"/"AD" is left out on purpose: ESPN headlines use "AD" for Anthony Davis.
const AD_LABEL = /^(advertisement|advertisements|advertising|sponsored|sponsored content|sponsored post|sponsored links?|promoted content|ad feedback)$/i;

const isAdHost = (host) => AD_HOSTS.test(host);
const isAdLabel = (text) => text.length < 40 && AD_LABEL.test(text.trim().replace(/[\s:–—-]+$/, ''));
// Google's ad iframes are named like this even when their src is blank or a blob.
const isAdFrameId = (id) => /^(google_ads_iframe|aswift_)/.test(id);

if (typeof module !== 'undefined') module.exports = { isAdHost, isAdLabel, isAdFrameId };
