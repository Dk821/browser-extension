# TechPulse: project notes

## Overview
TechPulse is a news popup for Chrome and Microsoft Edge. It collects technology, developer and car news from the sources you tick and shows it inside the popup.

- Manifest V3, plain HTML, CSS and JavaScript (ES modules)
- No build step, no dependencies, no background worker
- Version 1.0.0

## Run it
1. Open `chrome://extensions` or `edge://extensions`.
2. Turn on **Developer mode**.
3. Click **Load unpacked** and select the `techpulse/` folder.
4. After any code change, click **Reload** on the TechPulse card.

## News sources

| Source | Key | How it is read | Account | Comments | Points |
|---|---|---|---|---|---|
| Hacker News (default) | `hn` | Firebase API; Algolia for search and comments | No | Yes | Yes |
| daily.dev | `dd` | `api.daily.dev/public/v1` | Personal token | Yes | Yes |
| Bluesky | `bsky` | `public.api.bsky.app`, public curated feeds | No | Yes | Likes |
| Rundown AI | `rss` | RSS: `rss.beehiiv.com/feeds/2R3C6Bt5wj.xml` | No | No | No |
| TechCrunch | `tc` | RSS: `techcrunch.com/feed/` | No | No | No |
| Autocar India | `ac` | News sitemap: `autocarindia.com/news-sitemap.xml` | No | No | No |
| DEV Community | `dev` | `dev.to/api` | No | Yes | Reactions |
| XDA Developers | `xda` | RSS: `xda-developers.com/feed/` | No | No | No |
| The Register | `reg` | RSS: `theregister.com/headlines.rss` | No | No | No |
| Engadget | `eg` | RSS: `engadget.com/rss.xml` | No | No | No |
| Hugging Face | `hf` | RSS: `huggingface.co/blog/feed.xml` | No | No | No |
| Motor1 | `m1` | RSS: `motor1.com/rss/news/all/` | No | No | No |
| autoevolution | `ae` | RSS: `autoevolution.com/rss/backend.xml` | No | No | No |
| BleepingComputer | `bc` | RSS: `bleepingcomputer.com/feed/` | No | No | No |
| The Verge | `vg` | Atom: `theverge.com/rss/index.xml` | No | No | No |
| Lobsters | `lob` | JSON: `lobste.rs/hottest.json` | Yes | Count only | No |
| Ars Technica | `ars` | RSS: `feeds.arstechnica.com/arstechnica/index` | No | No | No |
| GitHub Blog | `ghb` | RSS: `github.blog/feed/` | No | No | No |
| Cloudflare Blog | `cf` | RSS: `blog.cloudflare.com/rss/` | No | No | No |
| Electrek | `el` | RSS: `electrek.co/feed/` | No | No | No |

## Tabs

**One source ticked**

| Source | Tabs |
|---|---|
| Hacker News | Top, Latest, AI, Coding, Cyber, GitHub, Show HN, Ask HN |
| daily.dev | Popular, Discussed, AI, Open Source, DevOps |
| Bluesky | Tech News, Flipboard, Open Source, Security, AI & Tech |
| DEV Community | Top, Latest, AI, Programming |
| Rundown AI, TechCrunch, Autocar India, XDA Developers, The Register, Engadget, Hugging Face, Motor1, autoevolution, Lobsters, BleepingComputer, The Verge, Ars Technica, GitHub Blog, Cloudflare Blog, Electrek | One tab each |

**Two or more sources ticked:** one mixed list, newest first, with a time filter (any time, 6 hours, 24 hours, 7 days).

The categories are picked from a dropdown next to the time filter.

| Category | Shows |
|---|---|
| All | Everything, newest first |
| Popular | Most points first |
| Discussed | Most comments first |
| Trending | Points and comments weighed against age |
| AI, Software, Coding, Programming, Cyber, Automobile | Keyword matches |
| Personal Use | Only your own RSS / Atom feeds |

Stories without points or comments (the five feed sources) do not appear in Popular, Discussed or Trending.

The mixed list takes one feed from each source: HN Top, daily.dev Popular, Bluesky Tech News, DEV Top (week), and each RSS or sitemap feed.

## Features
- Settings checklist to choose sources
- Search across all ticked sources; Rundown AI, Autocar India, XDA, The Register, Engadget, Hugging Face, Motor1, autoevolution, Lobsters, BleepingComputer, The Verge, Ars Technica, GitHub Blog, Cloudflare Blog, Electrek can only be searched within their latest feed
- Article view inside the popup: image, description, opening paragraphs, **Read full article**
- Conversation view for stories with comments (up to 80 comments)
- Optional image and description previews in the list
- Refresh, Load more, loading placeholders, error and retry states

## Files

```
manifest.json    permissions and extension settings
popup.html       popup layout, filters, article view, settings
popup.css        styles
popup.js         state, sources, tabs, rendering, events
js/api.js        Hacker News loading, search, caching
js/dailydev.js   daily.dev API and saved settings
js/bluesky.js    Bluesky feeds
js/devto.js      DEV Community API
js/rss.js        RSS feeds and news sitemap
js/customfeeds.js  user-added feeds: storage, site access, loading
js/feedmanager.js  add / edit / enable / delete feeds in settings
js/comments.js   conversations (HN, daily.dev, Bluesky, DEV)
js/thumbs.js     article previews and opening paragraphs
js/filters.js    topic keywords, labels, local search
js/utils.js      time, counts, safe URLs
assets/icons/    16, 48 and 128 px icons
```

## Permissions and stored data

| Permission | Why |
|---|---|
| `storage` | Remember ticked sources and the daily.dev token |
| Hacker News, Algolia, beehiiv, TechCrunch, Autocar India, dev.to, XDA, The Register, Engadget, Hugging Face, Motor1, autoevolution, Lobsters, BleepingComputer, The Verge, Ars Technica, GitHub Blog, Cloudflare Blog, Electrek | Load news (required) |
| `api.daily.dev` | Asked when daily.dev is saved |
| A custom feed's site | Optional, asked when a feed is added or enabled |
| All websites | Optional, asked for previews and article text on other sites |

- Stored in `chrome.storage.local`: `sources`, `ddToken` and `customFeeds`.
- The token is sent only to `api.daily.dev`. Do not put it in the code or in git.
- No analytics or tracking.

## How to add a source
- **RSS feed:** add a `{ rss, label }` entry in `popup.js`, then add it to `SOURCES`, `NAMES`, `MAIN` and `FOOTERS`.
- **API:** add a loader in `js/` that returns `{ stories, cursor, exhausted }`, and connect it in `pagedLoader` and `fetchPage`.
- **Both:** add a checkbox in `popup.html` and the host in `manifest.json`.

Each story has: `id`, `title`, `url`, `host`, `score`, `comments`, `time` (Unix seconds), `summary`, `image`, `discussUrl`, `label`.

## Limits
- Topic tabs use keywords, so some stories are missed or misplaced.
- Article text depends on the site; pages that block reading, need sign-in or are built by scripts show only the summary.
- Autocar India has no RSS feed; a change to its sitemap would break that source.
- Bluesky feeds are run by third parties and may disappear.

## Testing status
Recent changes were checked with JavaScript syntax checks and a simulated popup with fake data. Some live feeds (TechCrunch, Autocar India, DEV) were also checked. The popup still needs a manual run in Chrome or Edge:

- [ ] Each source loads on its own
- [ ] Mixed list, tabs and time filter
- [ ] Article view, article text and conversations
- [ ] daily.dev with a real token
- [ ] Settings save and reload

## Related folder
`../dailydev-popup/` is a separate, smaller daily.dev extension. It is not part of TechPulse.
