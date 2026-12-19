# TechPulse: how the data works

## 1. Overall flow

```
Open popup
  -> read saved sources and token (chrome.storage.local)
  -> build tabs
  -> fetch (only ticked sources)
  -> convert every item to one story shape
  -> merge, remove duplicates, sort          (2+ sources)
  -> search -> time filter -> topic -> rank
  -> draw cards
  -> click: article view / conversation (fetched only then)
```

## 2. Kind of data

Every source is converted to the same **story** object, so the rest of the code does not care where it came from.

| Field | Type | Meaning |
|---|---|---|
| `id` | number or text | ID in the source (or the URL) |
| `title` | text | Headline |
| `url` | URL or empty | Article link |
| `host` | text | Site name, without `www.` |
| `score` | number or none | Points, likes or reactions |
| `comments` | number or none | Comment or reply count |
| `time` | number | Publish time, Unix seconds |
| `summary` | text | Short description, up to 300 characters |
| `image` | URL or empty | Thumbnail |
| `discussUrl` | URL | Discussion page |
| `label`, `tags` | text | Card label and source tags |

Added in the mixed list: `source` (key such as `hn` or `tc`). Used for conversations: `atUri` (Bluesky), `ddId` (daily.dev), `devtoId` (DEV).

All text is handled as plain text; HTML from a source is never inserted into the page. Only `http` and `https` links are accepted.

## 3. How data is fetched

| Source | Request | Per step | Next page | Time limit |
|---|---|---|---|---|
| Hacker News | ID list (`topstories`, `newstories`, `showstories`, `askstories`), then one request per story | 20 | Next 20 IDs | 8 s |
| daily.dev | Feed or tag, with your token | 20 | Cursor | 10 s |
| Bluesky | `getFeed`; only posts that share a link | up to 30 | Cursor | 10 s |
| DEV Community | `articles` | 20 | Page number | 10 s |
| Rundown AI, TechCrunch, XDA Developers, The Register, Engadget, Hugging Face, Motor1, autoevolution, BleepingComputer, The Verge, Ars Technica, GitHub Blog, Cloudflare Blog, Electrek | One RSS or Atom file | whole file (Electrek: newest 40) | None | 10 s |
| Lobsters | `hottest.json` | 25 | None | 10 s |
| Autocar India | News sitemap | newest 40 | None | 10 s |

- Hacker News stories load **8 at a time** in parallel. Deleted, dead and non-story items are skipped.
- A story that fails is skipped. The load fails only if nothing could be loaded.
- Results are kept in memory while the popup is open, so switching tabs does not fetch again. **Refresh** clears this.
- Each tab load has a request number; a late answer for an old tab is ignored.

### Keyword tabs (one source: Hacker News)
AI, Coding, Cyber and GitHub share one pool from Top stories:

1. Load 100 top stories into the pool.
2. Keep those that match the keywords.
3. **Load more** reads further in steps of 100, up to 3 steps per click, stopping once 10 new matches are found.

### Mixed list (two or more sources)
1. Each ticked source gives one feed: HN Top, daily.dev Popular, Bluesky Tech News, DEV Top (week), or its RSS or sitemap.
2. All are fetched at the same time.
3. A failed source is named in a notice; the others still show. An error appears only if all fail.
4. Stories with a URL already in the list are removed (same link, first one kept).
5. The list is sorted **newest first**.
6. **Load more** asks each source that has more, then merges and sorts again. New items can appear higher up.

## 4. Rank system

Ranking applies only to the mixed list. It re-orders what is already loaded and makes no new requests.

| Tab | Order | Formula |
|---|---|---|
| All and topic tabs | Newest first | `time` |
| Popular | Highest score | `score` |
| Discussed | Most comments | `comments` |
| Trending | Engagement against age | `(score + 2 * comments) / sqrt(ageHours + 2)` |

**Trending example**

| Story | Score | Comments | Age | Result |
|---|---|---|---|---|
| A | 100 | 20 | 1 hour | (100 + 40) / sqrt(3) = **80.8** |
| B | 500 | 200 | 24 hours | (500 + 400) / sqrt(26) = **176.5** |

B ranks higher: age lowers the result slowly, so strong engagement can outweigh freshness. Comments count double. A story with no usable timestamp counts as 30 days old.

**Notes**
- Popular, Discussed and Trending show only stories with a value above 0, so RSS and sitemap stories are not in them.
- Points, likes and reactions are compared as equal numbers, although each site has a different scale.
- With one source, the order is whatever that source returns.

## 5. Filters

Applied in this order: **search -> time -> topic -> rank**.

### Time filter (mixed list)
Any time, 6 hours, 24 hours or 7 days. A story stays if `time >= now - hours`.

### Topic tabs
| Tab | A story is included when |
|---|---|
| AI | Words such as AI, LLM, OpenAI, Claude, machine learning; all Rundown AI and Hugging Face stories |
| Coding | Programming, developer, API, database, Linux, Docker, language names |
| Programming | Narrower: languages, compiler, algorithm, syntax, concurrency |
| Cyber | Security, vulnerability, CVE, malware, breach, hacker, privacy; all BleepingComputer stories |
| Automobile | Car, EV, Tesla, Waymo, self-driving, Transportation; all Autocar India, Motor1, autoevolution and Electrek stories |
| Software | Software, app, Windows, macOS, Linux, Android, iOS, browser, extension, firmware, update, release, open source |
| GitHub (HN only) | GitHub, open source, repo words, or a GitHub, GitLab, Codeberg or sr.ht link |

**Matching rules**
- Whole words only, so `AI` does not match "said".
- Most words ignore capitals. Short or ambiguous ones (`AI`, `Rust`, `Swift`, `Java`, `Ford`) must match exactly.
- The mixed list checks title, summary and source tags. The Hacker News keyword tabs check the title only.
- One story can match several topics.

The full word lists are in `js/filters.js`.

### Card label (single-source view)
If a source gives no label, the first match wins: Show HN, Ask HN, AI, Cyber, GitHub, Coding, otherwise Tech. In the mixed list the label is the source name.

## 6. Search

Search asks every ticked source, not only the stories already loaded. It starts 500 ms after you stop typing.

| Source | What is searched | More results |
|---|---|---|
| Hacker News | All stories (Algolia), 20 per page | Yes |
| daily.dev | All posts, with your token | Yes |
| DEV Community | All articles | Yes |
| TechCrunch | All articles (`?s=term&feed=rss2`), 20 per page | Yes |
| Bluesky | All of Bluesky, first 100 posts; only posts with a link | No |
| Rundown AI, Autocar India, XDA Developers, The Register, Engadget, Hugging Face, Motor1, autoevolution, Lobsters, BleepingComputer, The Verge, Ars Technica, GitHub Blog, Cloudflare Blog, Electrek | Only the latest feed (title, site, summary) | No |

With two or more sources, results are merged, de-duplicated and sorted newest first. The time filter and topic tabs apply to the results.

## 7. When you open a story

1. The popup shows the image, title and summary from the feed.
2. It reads the article page for a missing image and the opening paragraphs:
   - picks the block of the page with the most paragraph text
   - skips menus, footers, captions and paragraphs under 60 characters
   - keeps lists and headings inside that block, stops at about 8,000 characters (reads at most 1.5 MB)
   - for posts written on daily.dev itself, the post content from the daily.dev API is used instead
3. Text over 500 characters starts folded to six lines, with **Read more**.
4. If the site cannot be read, you get the summary and a button to allow access.

## 8. Conversations

Fetched only when you open them.

| Source | From |
|---|---|
| Hacker News | Algolia item tree |
| daily.dev | Post comments (first 50 top-level) |
| Bluesky | Post thread |
| DEV Community | Comments by article |

Replies are flattened depth-first, indented up to 4 levels, and limited to 80 comments.

## 9. Previews in the list (optional)
When previews are on, Hacker News cards read the article's description and image as they scroll into view, 4 pages at a time, reading up to 512 KB of each.
