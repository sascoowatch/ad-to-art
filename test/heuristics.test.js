const assert = require('node:assert');
const { isAdHost, isAdLabel, isAdFrameId } = require('../extension/heuristics.js');

for (const h of ['doubleclick.net', 'googleads.g.doubleclick.net', 'tpc.googlesyndication.com', 'securepubads.g.doubleclick.net', 'ib.adnxs.com', 'adservice.google.co.uk']) assert.ok(isAdHost(h), h);
for (const h of ['example.com', 'notdoubleclick.net', 'doubleclick.net.evil.example', 'google.com', 'adnxs.com.example.org', 'cnn.com']) assert.ok(!isAdHost(h), h);

for (const t of ['Advertisement', 'ADVERTISEMENT', ' Sponsored ', 'Advertisement:', 'Sponsored Content', 'Ad Feedback', 'Advertisement —']) assert.ok(isAdLabel(t), t);
for (const t of ['Ad', 'AD', 'ads', 'Sponsored by the city council to build a new park', 'Advertisement for a better life', 'Add to cart', 'Paid content', '']) assert.ok(!isAdLabel(t), t);

assert.ok(isAdFrameId('google_ads_iframe_/1234/top_0') && isAdFrameId('aswift_1') && !isAdFrameId('video-embed') && !isAdFrameId('my_google_ads_iframe'));
console.log('heuristics: all assertions passed');
