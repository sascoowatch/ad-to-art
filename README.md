# Ad to Art

Browser extension prototype: replaces ad slots with public-domain paintings from the Met and the Rijksmuseum.
The extension itself has no accounts, sends no network requests, and does no tracking or data collection.
Permissions: it runs on web pages, plus `storage` (remembers sites you switched off, in this browser only) and `activeTab` (reads the current site's name when you click the toolbar icon).
This covers the extension only: hiding an ad does not stop the page from loading it, so ad networks can still track you as before.

## Build and try it

```
node tools/build.mjs 40      # downloads ~40 paintings per museum, 7 wide Met handscrolls and the EasyList rules into extension/
node tools/build.mjs --wide-only   # add just the wide works to the existing pack
node tools/build.mjs --rules-only   # refresh only the EasyList rules (no museum requests)
node test/pick.test.js       # unit test for artwork matching
node test/rights.test.mjs    # unit test for the Rijksmuseum image-rights check
node test/rules.test.mjs     # unit test for the EasyList parser and rule sharding
node test/heuristics.test.js # unit test for the ad-label and ad-host signals
```

- Click the toolbar icon to switch the extension off (or back on) for the current site; the page reloads.
- Chrome: `chrome://extensions` -> Developer mode -> Load unpacked -> choose `extension/`.
- Firefox: `about:debugging` -> This Firefox -> Load Temporary Add-on -> choose `extension/manifest.json`.
- Browser tests (`test/browser/`, Node 22+, need a Chromium that still honours `--load-extension`: Edge, or Chrome for Testing; branded Chrome 137+ ignores it). Usage: `node test/browser/layout.mjs <browser.exe> <extension dir>` (page geometry unchanged), `heur-test.mjs` (heuristics), `toggle-test.mjs` (per-site switch; assumes the extension id derived from the folder path, edit EXT_ID if you move it), `live-test.mjs <browser.exe> <ext|base> <outDir> <extDir> <urls...>` (live pages, metrics to JSON and screenshots). Keep live runs to about two sites per browser; more tabs per browser made the driver time out.
- Without installing: serve this folder on localhost and open `test/index.html` (see the shim at the bottom of that page).

## Live-site results (unpacked, headless, December 2026)
Chrome for Testing 159.0.8154.112, same page loaded with and without the extension: Guardian 20 slots, CNN 12, ESPN 3, weather.com 3 (38 total). No horizontal overflow introduced; page height CNN -98px, ESPN +54px. Fox News, CNET, BBC, Forbes and IMDb (human check) had nothing to replace or were blocked; Daily Mail came up blank with the extension on that run only.
The notes below are from the earlier Edge 159 runs:
- Slots replaced with the per-site rules: Guardian 20, CNN 12, ESPN 3, Fox News 15 on a run that served ads (0 on a later run: ad serving varies). Before per-site rules it was Guardian 12, CNN 6.
- BBC (no ads in the UK), Forbes, weather.com and IMDb were blank, blocked or errored with and without the extension, so they are not counted. Daily Mail loaded but no slot matched.
- CNET's top ad (`div.pgnav`) is still missed: EasyList has no rule for it.
- Fox News: with slots replaced the page was about 3750px taller than a baseline load (15 slots x 250px). That is the decision below, not a bug. The earlier horizontal overflow is gone.
- CNN: the header overflows horizontally in some regional variants with or without the extension.
- Missed ads cannot be counted: the detector found none even without the extension. Only CNET's blank gap was seen by eye.

## Heuristics on top of the list (prototype)
After the EasyList pass, three signals catch slots the list misses. Each replaced slot carries its signal in the `data-ad-to-art` attribute (`list`, `label`, `iframe` or `empty`).
- **label**: a text node that is only "Advertisement", "Sponsored", "Sponsored Content" or "Ad Feedback" (plain "Ad"/"AD" is excluded on purpose), where the largest ancestor holding no other visible text is slot-sized (100x50 to 700px tall, no main/article/form/video/nav inside).
- **iframe**: an iframe whose host is a known ad network, or whose id starts with `google_ads_iframe`/`aswift_`.
- **empty**: a block at least 300px wide and 90, 250, 280 or 600px tall (±8) with no text, media, links or iframes, no background image, in flow, that reserves its own height (`min-height` of 80px or more, or an inline `height`), and is still empty at two scans (3.5 s and 9 s after load). Meant for slots whose ad never arrived, like CNET's Pogo boxes.

Measured on Chrome for Testing 159, one load per site, headless, with scrolling:
- First 10 sites (Guardian, BBC, CNN, Fox, ESPN, CNET, Daily Mail, weather.com, Forbes, IMDb): list 20, label 4, iframe 0.
- Next 20 sites (NYT, Washington Post, USA Today, NBC, CBS, Independent, Telegraph, Mirror, The Sun, Metro, BuzzFeed, HuffPost, Business Insider, The Verge, TechRadar, Allrecipes, Healthline, WebMD, Sky Sports, IGN): list 154, label 6, iframe 0. Healthline's run errored. Labels all came from The Sun (six 1366x330 billboard modules); 9 sites rendered a full page and 10 had their height pinned at 900px (cookie walls on the ones inspected; slots behind them were still replaced).
- Total across 30 sites: list 174, label 10, iframe 0. The list always runs first, so the label and iframe catches are extra by construction.
- False positives: none seen among the 10 label catches. They sit on two sites (weather.com, The Sun). All were judged from their markup (`adContainer` / `advert-wrapper advert-section` classes, or a "Sponsored Content" native-ad widget), and the replaced slots were checked in screenshots; I did not take before screenshots, so "it was an ad" rests on the markup and on the container holding no visible text beyond the label.
- The iframe signal added nothing: the list already matches Google's ad iframes, and these pages served no other ad-network iframes in headless Chrome. It is untested on a real ad-network host outside the local DOM test.
- Empty signal, same 30 sites reloaded: 6 catches, all on CNET (`div.pgnav` 1351x246 and five `data-pogo` boxes, `main-1`..`main-4` and `footer-1`, 1312x250). All six are Pogo ad-slot placeholders and now show art (checked in a screenshot of the top box). Zero on the other 29 sites, so no false positives seen. List, label and iframe counts did not change. An earlier looser version (no reserved-height rule, no second scan) flagged many boxes on BBC and the Guardian, so those two conditions are what keep it quiet.
- Weakness: the empty signal fired on one site, so it is tuned to CNET. A slot that reserves space in a stylesheet class at a non-standard height, or fills after 9 s, is missed; a module that stays empty for 9 s with a reserved standard height would be a false positive.
- Cost: scanning the text nodes takes 1-8 ms on pages with 3,000-8,000 text nodes.
- DOM test (`test/browser/heur-test.mjs`): label and host-based iframe positives are replaced; decoys are not (a label beside a real headline, plain "AD", a label next to an article, an ordinary iframe, a sponsored link, an empty box with no reserved height, an empty box that fills with text before the second scan).

## Pack content
Works with nudity or violence are kept out through the `EXCLUDE` list at the top of `tools/build.mjs` (checked by eye on contact sheets of the whole pack; titles alone are not enough). Add a pack file name there and rebuild, or re-run the build, to drop more.

## Known limits (prototype)
- EasyList plus the two signals above: generic rules, per-site rules and exceptions. "Everywhere except site X" rules (`~x.com##...`) and extended syntax (`:has-text`, scriptlets) are skipped. Rules the browser rejects are dropped at load.
- Slots inside ad iframes are not processed; the iframe element in the parent page is replaced instead, which covers the common case.
- A slot that is itself an iframe or image gets the art as a sibling, which can shift flex or grid layouts.
- In an in-flow block slot the art follows the slot's width; elsewhere (flex/grid items, floats, positioned or inline slots) it keeps the width measured at replacement. Height is always the measured height.
- Decision: every matched slot gets art, including reserved slots the site would collapse when no ad fills them. Some pages therefore end up taller than normal. Revisit if it annoys.
- Paintings much wider or taller than the slot are shown whole over a blurred copy of themselves; others are cover-cropped. Banner slots (3:1 to about 10:1) are served by 7 Met handscrolls (public domain, 3.8:1 to 9.3:1, full-size scans); a few scans carry a black scanner border that shows above and below. Slots wider than about 10:1 still fall back to the blur.
- Image URLs are per-session in Chrome (`use_dynamic_url`), so a page cannot probe for them. Firefox uses a random per-install address. A `data-ad-to-art` attribute on replaced slots still tells a page that something replaced them.
- The Met throttles (HTTP 403) back-to-back pack builds. The build retries with backoff and keeps the old pack if it still fails.
- Firefox is untested. Chrome was tested as Chrome for Testing (headless, unpacked) and Edge, not as a normal signed-in install. The toolbar popup was tested through storage, not by clicking it on a live tab.

Licence: GPLv3 (`LICENSE`), because the ad rules derive from EasyList; see extension/NOTICE.md for third-party material.

## Chrome Web Store pack
`store/listing.md` (listing text, permission justifications), `store/privacy.html` (privacy policy to host), icons from `node tools/icons.mjs`. Upload zip: `python tools/pack.py` writes `dist/ad-to-art-<version>.zip` with `manifest.json` at the root. (Git Bash's `tar` makes a tar file even when named .zip, which the store rejects.)

Support: if this is useful to you, you can buy me a coffee at https://buymeacoffee.com/shahsas
