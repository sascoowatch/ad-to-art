# Chrome Web Store listing: Ad to Art

Paste each block into the matching field of the developer dashboard. Replace the two `[PLACEHOLDERS]`.

## Name
Ad to Art

## Summary (max 132 characters)
Replaces ads on web pages with public-domain paintings from the Met and Rijksmuseum. No tracking, nothing leaves your browser.

## Category
Fun (alternative: Photos)

## Language
English

## Description
Ad to Art swaps the ad slots on the pages you visit for paintings. Every painting is in the public domain, from the Metropolitan Museum of Art and the Rijksmuseum, and is shown with its title, artist, date and museum.

How it works
- It finds ad slots with EasyList's cosmetic filters, plus a few extra signals: "Advertisement" or "Sponsored" labels, known ad-network iframes, and reserved-but-empty ad boxes.
- It picks the painting whose shape is closest to the slot. Wide banners get panoramic handscrolls.
- It runs entirely in your browser. The paintings and filter rules ship inside the extension, so browsing triggers no requests of its own.

Privacy
- No tracking, no accounts, no analytics, no remote code.
- The only thing stored is the list of sites where you turned it off, kept in this browser.

Good to know
- This is not an ad blocker. It hides the slot and fills it with art; the page still loads the ad underneath.
- Every matched slot gets art, even a slot the site would have collapsed when no ad arrived, so some pages end up taller.
- Detection is imperfect. Some ads are missed, and now and then a non-ad box is replaced. Use the toolbar button to turn it off for a site.

Credits
- Artworks: The Metropolitan Museum of Art Open Access (CC0) and the Rijksmuseum (CC0 / Public Domain Mark).
- Ad selectors: EasyList (https://easylist.to/), GPLv3+ / CC BY-SA 3.0+.
- Source code, GPLv3: https://github.com/sascoowatch/ad-to-art

## Single purpose (Privacy tab)
Replace advertisement slots on web pages with public-domain artworks.

## Permission justifications (Privacy tab)
- storage: Saves the list of sites where the user turned the extension off, in chrome.storage.local, so the choice survives restarts. It is never sent anywhere.
- activeTab: When the user opens the toolbar popup, reads the address of the current tab to show the site name and the on/off switch, and reloads the tab after the switch is changed.
- Content script on http(s) pages: Finds ad slots in the page and replaces them with a painting. This needs to run on any site the user visits, because ad slots are on any site. Page content is read only in the browser, to measure and match slots, and is never stored or transmitted.
- Web-accessible resources (pack/*.jpg, rules/*.json): Lets the content script load the bundled paintings and per-site rules.

## Remote code
No. All code, images and rules are in the package.

## Data usage (Privacy tab)
Collects none of the listed data types. Tick all three certifications:
- not sold or transferred to third parties outside the approved use cases
- not used or transferred for purposes unrelated to the single purpose
- not used or transferred to determine creditworthiness or for lending

## Privacy policy URL
[URL where store/privacy.html is hosted, e.g. GitHub Pages]

## Still needed (not generated)
- At least one 1280x800 screenshot (or 640x400). Use your own capture; avoid a nude painting and avoid third-party site content you do not have rights to show. A neutral page of your own with art in it is safest.
- Small promo tile, 440x280 (required by the dashboard).
