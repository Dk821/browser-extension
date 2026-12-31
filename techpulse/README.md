# TechPulse

A compact, privacy-first technology news popup for Chrome and Microsoft Edge, powered by the public Hacker News API.

Plain HTML, CSS and vanilla JavaScript (ES modules), Manifest V3. No build step, no dependencies, no background worker.

## Install (unpacked)

**Chrome:** open `chrome://extensions` → enable *Developer mode* → *Load unpacked* → select this `techpulse/` folder.

**Edge:** open `edge://extensions` → enable *Developer mode* → *Load unpacked* → select this `techpulse/` folder.

Pin the TechPulse icon from the toolbar's extensions menu, then click it.

## Features
- Tabs: Top, Latest, AI, Coding, Cyber, GitHub, Show HN, Ask HN
- Search asks every ticked source: Hacker News, daily.dev, TechCrunch, DEV Community and Bluesky (first 100 posts, all of Bluesky) are searched in full; Rundown AI, Autocar India, XDA, The Register, Engadget, Hugging Face, Motor1, autoevolution, Lobsters, BleepingComputer, The Verge, Ars Technica, GitHub Blog, Cloudflare Blog, Electrek have no search, so only their latest feed is checked
- Click the logo to return to the home feed (first tab or All, search and filters cleared)
- Refresh button, loading skeletons, error state with Retry
- Click a card to see its image and description inside the popup, with **Read full article** and **Discussion** links (Ctrl/Cmd-click opens the article directly). Stories with comments show a comment icon; it opens the conversation inside the popup (Hacker News, daily.dev and Bluesky; up to 80 comments, daily.dev first page only). Long text starts folded with a **Read more** button. The article text (up to about 8000 characters) and any missing image are read from the article page: this works for TechCrunch, and for other sites after you allow previews

AI, Coding and GitHub are client-side keyword filters (word-boundary matching on titles, plus GitHub/GitLab domains) applied to the top ~100 stories. They are not official Hacker News categories.

## Descriptions and thumbnails
Ask HN / Show HN posts with text show a 2-line description from the post itself (no extra permission).

## Article previews (optional, off by default)
The image button in the header turns on article previews: a 2-line description (`og:description`) and thumbnail. Hacker News has no images, so TechPulse reads each article page's `og:image` tag directly from the article's site. This needs access to all websites, so it is an *optional* permission the browser asks for only when you click the button; clicking again revokes it. Requests send no cookies or referrer, only the first ~512 KB of each page is read, and nothing is stored or sent anywhere except the article's own site.

## Choosing news sources
In the gear menu, tick any of **Hacker News** (default), **daily.dev**, **Bluesky**, **Rundown AI**, **TechCrunch**, **Autocar India**, **DEV Community**, **XDA Developers**, **The Register**, **Engadget**, **Hugging Face**, **Motor1**, **autoevolution**, **Lobsters**, **BleepingComputer**, **The Verge**, **Ars Technica**, **GitHub Blog**, **Cloudflare Blog**, **Electrek**, then Save. Only ticked sources are fetched. With one ticked you get that source's own tabs. With several ticked there is one list with a category dropdown (All, Popular, Discussed, AI, Software, Coding, Trending, Programming, Cyber, Automobile, Personal Use; Personal Use shows only the feeds you added). Popular ranks by points, Discussed by comments and Trending by points against age (RSS stories have neither, so they are not in those three); the rest match keywords. The list behind them: shows stories from each (HN Top, daily.dev Popular, Bluesky Tech News, Rundown AI, TechCrunch, Autocar India, DEV Community Top, XDA Developers, The Register), newest first, with a time filter (6 hours, 24 hours, 7 days). Filters apply to what is shown.

Engadget is read from `https://www.engadget.com/rss.xml` (host access to `www.engadget.com`). Hugging Face is read from `https://huggingface.co/blog/feed.xml` (host access to `huggingface.co`). Motor1 (`https://www.motor1.com/rss/news/all/`) and autoevolution (`https://www.autoevolution.com/rss/backend.xml`) are RSS feeds too. BleepingComputer, The Verge, Ars Technica, GitHub Blog, Cloudflare Blog, Electrek are read from their RSS or Atom feeds, Lobsters from `https://lobste.rs/hottest.json`. Rundown AI is The Rundown AI's RSS feed (`https://rss.beehiiv.com/feeds/2R3C6Bt5wj.xml`) and needs host access to `rss.beehiiv.com`. TechCrunch is read from `https://techcrunch.com/feed/` (host access to `techcrunch.com`). Autocar India has no RSS feed, so its news sitemap (`https://www.autocarindia.com/news-sitemap.xml`) is read (host access to `www.autocarindia.com`). DEV Community uses the public `https://dev.to/api/` (tabs: Top, Latest, AI, Programming; comments included; host access to `dev.to` so article text can be read). XDA Developers is read from `https://www.xda-developers.com/feed/` (host access to `www.xda-developers.com`). The Register is read from `https://www.theregister.com/headlines.rss`, which redirects to `api.theregister.com` (host access to both).

## Custom RSS / Atom feeds
In the gear menu, **Add RSS Feed** takes a name, a feed address and a category (All, Popular, Discussed, AI, Software, Coding, Trending, Programming, Cyber, Automobile, Personal Use). The browser asks for access to that site only (with and without `www.`), then the feed is fetched and is saved only if it holds at least one article. Saved feeds can be enabled, disabled, edited and deleted; changes apply at once. Deleting a feed gives up access to its site if no other feed uses it.

Images come from the feed (thumbnail, enclosure, media content or the first picture in the post). If a story has none, the article page's preview image is used when TechPulse may read that site: the feed's own site, or any site once previews are on.

Enabled feeds behave like ticked RSS sources: mixed with the ticked built-in sources (one source alone keeps its own tab), included in search and Refresh. A feed's stories always appear under the tab matching its category (All means no extra tab); the topic tabs also match by keyword. Feed stories have no points or comments, so in Popular, Discussed and Trending they are listed below stories that do. Feeds are stored in `chrome.storage.local` under `customFeeds`.

## Optional daily.dev source
Open the gear icon and tick daily.dev. Every daily.dev API endpoint needs a personal access token from your own daily.dev account (https://app.daily.dev/settings/api), so this is opt-in: Hacker News stays the default and needs no account. When you save a token, the browser asks for access to `api.daily.dev`; the token is stored in `chrome.storage.local` and sent only to api.daily.dev. "Remove token" deletes it and returns to Hacker News. daily.dev tabs: Popular, Discussed, and the AI / Open Source / DevOps tags, with Load more via cursor pagination. Cards include daily.dev's summary and image. The tag slugs were checked against the live API.

## Optional Bluesky source
In the gear menu tick **Bluesky** for tech news shared on Bluesky. It uses public curated feeds (Tech News, Flipboard Tech, Open Source, Security, AI & Tech) via `public.api.bsky.app`; no account, token or extra permission is needed. Only posts that share a link are shown, using the link's title, description and image; likes become the score and the comments link opens the Bluesky post. The feeds are run by third parties and may change or disappear; they are listed in `BSKY_TABS` in `popup.js`.

## Privacy
- Permissions: `storage` (only to remember the optional daily.dev choice/token) and required host access to `https://hacker-news.firebaseio.com/*`, `https://hn.algolia.com/*` `https://rss.beehiiv.com/*` `https://techcrunch.com/*` `https://www.autocarindia.com/*` `https://dev.to/*` `https://www.xda-developers.com/*`, `https://www.theregister.com/*` and `https://api.theregister.com/*` `https://www.engadget.com/*`, `https://huggingface.co/*`, `https://www.motor1.com/*` `https://www.autoevolution.com/*`, `https://github.blog/*`, `https://blog.github.com/*`, `https://lobste.rs/*`, `https://www.bleepingcomputer.com/*`, `https://www.theverge.com/*`, `https://feeds.arstechnica.com/*`, `https://arstechnica.com/*`, `https://blog.cloudflare.com/*`, `https://electrek.co/*` (all-sites access is optional, see above)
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
