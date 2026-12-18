# TechPulse

A compact, privacy-first technology news popup for Chrome and Microsoft Edge, powered by the public Hacker News API.

Plain HTML, CSS and vanilla JavaScript (ES modules), Manifest V3. No build step, no dependencies, no background worker.

## Install (unpacked)

**Chrome:** open `chrome://extensions` → enable *Developer mode* → *Load unpacked* → select this `techpulse/` folder.

**Edge:** open `edge://extensions` → enable *Developer mode* → *Load unpacked* → select this `techpulse/` folder.

Pin the TechPulse icon from the toolbar's extensions menu, then click it.

## Features
- Tabs: Top, Latest, AI, Coding, GitHub, Show HN, Ask HN
- Instant local search over already-loaded stories (no extra requests)
- Refresh button, loading skeletons, error state with Retry
- Click a card to open the article (or the HN discussion if there is no URL); the comment count links to the discussion

AI, Coding and GitHub are client-side keyword filters (word-boundary matching on titles, plus GitHub/GitLab domains) applied to the top ~100 stories. They are not official Hacker News categories.

## Descriptions and thumbnails
Ask HN / Show HN posts with text show a 2-line description from the post itself (no extra permission).

## Article previews (optional, off by default)
The image button in the header turns on article previews: a 2-line description (`og:description`) and thumbnail. Hacker News has no images, so TechPulse reads each article page's `og:image` tag directly from the article's site. This needs access to all websites, so it is an *optional* permission the browser asks for only when you click the button; clicking again revokes it. Requests send no cookies or referrer, only the first ~200 KB of each page is read, and nothing is stored or sent anywhere except the article's own site.

## Optional daily.dev source
Open the gear icon to switch the news source to daily.dev. Every daily.dev API endpoint needs a personal access token from your own daily.dev account (https://app.daily.dev/settings/api), so this is opt-in: Hacker News stays the default and needs no account. When you save a token, the browser asks for access to `api.daily.dev`; the token is stored in `chrome.storage.local` and sent only to api.daily.dev. "Remove token" deletes it and returns to Hacker News. daily.dev tabs: Popular, Discussed, and the AI / Web Dev / Open Source / DevOps tags, with Load more via cursor pagination. Cards include daily.dev's summary and image. The tag slugs were checked against the live API.

## Optional Bluesky source
In the gear menu choose **Bluesky** for tech news shared on Bluesky. It uses public curated feeds (Tech News, Flipboard Tech, Open Source, Security, AI & Tech) via `public.api.bsky.app`; no account, token or extra permission is needed. Only posts that share a link are shown, using the link's title, description and image; likes become the score and the comments link opens the Bluesky post. The feeds are run by third parties and may change or disappear; they are listed in `BSKY_TABS` in `popup.js`. Bluesky's search endpoint requires login, so search stays local.

## Privacy
- Permissions: `storage` (only to remember the optional daily.dev choice/token) and required host access to `https://hacker-news.firebaseio.com/*` only (all-sites access is optional, see above)
- No analytics, tracking, cookies, accounts, storage, history/tab access or remote scripts
- Requests are made only when the popup opens or you press Refresh; requests send no credentials
- CSP restricts scripts to the extension and network connections to the HN API

## Structure
```
manifest.json  popup.html  popup.css  popup.js
js/api.js      HN fetching, timeouts, concurrency pool (8), caching
js/filters.js  category keyword filters, labels, search
js/utils.js    relative time, count formatting, URL safety
assets/icons/  16 / 48 / 128 px icons
```

## Packaging
Zip the contents of the `techpulse/` folder (with `manifest.json` at the zip root) for store submission.

## Testing results
Verified automatically against the live Hacker News API (Node 22): Top, Latest, Show HN and Ask HN each returned 20 valid stories; AI/Coding/GitHub filters returned relevant results and rejected false positives ("said", "Spain", "Javascript" ≠ Java); time/count/URL helpers behave correctly (`javascript:` URLs are rejected); `manifest.json` parses as valid JSON.

Not yet verified: loading the popup in a real Chrome/Edge window (visual layout, scrolling, console, retry state). Please load it unpacked and run through the checklist once.
