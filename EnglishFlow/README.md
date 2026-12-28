# EnglishFlow

Offline-first English learning extension for Chrome and Microsoft Edge (Manifest V3). No build step, no dependencies.

## Install

1. Open `chrome://extensions` (or `edge://extensions`).
2. Turn on **Developer mode**.
3. Choose **Load unpacked** and select this `EnglishFlow` folder.

## Layout

| Folder | Contents |
| --- | --- |
| `popup/`, `dashboard/` | The two interfaces. Every module runs in both |
| `pages/<module>/` | One file per dashboard module, exporting `render()` |
| `scripts/` | Storage, progress, quiz logic, RSS, UI helpers |
| `data/` | All lesson content and the feed list (JSON) |
| `background/` | Service worker that downloads the RSS XML |
| `styles/` | Themes and shared components |

## Adding content

Edit the JSON files in `data/`, then run `npm test` (Node 20+) to check their shape.
Question rows are `[question, correct answer, wrong, wrong, wrong, explanation]`; options are shuffled when shown.

## Refresh and Load more

The Refresh button downloads the feeds, adds new idioms and phrasal verbs from UsingEnglish and reorders the bundled lists. Lesson content only changes when the JSON files do.

## Adding mistakes without a new release

The Refresh button also downloads `data/common-mistakes.json` from this repository's `main` branch (the address is in `data/remote.json`).
Edit that file, run `npm test`, commit and push. Each row is `["wrong", "right", "why", "type"]`. GitHub may take a few minutes to serve the new copy.
Rows are added to the bundled list and replace rows with the same wrong sentence. Removing a row online does not remove it from installed copies.

## RSS feeds

Feeds are listed in `data/rss-sources.json`. A feed on a new domain also needs that domain in `host_permissions` in `manifest.json`.

Behaviour of the sources when last checked (December 2026):

- UsingEnglish sends no CORS headers, so the extension relies on its host permissions.
- UsingEnglish idiom and phrasal verb feeds update rarely.

## Privacy

Progress is stored only in `chrome.storage.local`. Network requests go to UsingEnglish and GitHub on refresh, and to Google Forms only when you open “Contact us”.
