# EnglishFlow: Project Architecture

An offline-first English learning extension for Chrome and Microsoft Edge (Manifest V3).
Plain HTML, CSS and JavaScript modules: no build step, no runtime dependencies, no backend.
For installing and editing content, see [README.md](README.md).

## Overview

```mermaid
flowchart TD
  subgraph UI[Interfaces]
    P[Popup<br>popup/]
    D[Full-page dashboard<br>dashboard/]
  end
  P --> M[Page modules<br>pages/*]
  D --> M
  M --> S[Shared scripts<br>scripts/*]
  S --> J[(Bundled JSON<br>data/)]
  S --> L[(chrome.storage.local)]
  S -- message --> W[Service worker<br>background/]
  W --> R[RSS publishers]
  S -- on Refresh --> G[GitHub raw file]
  P -- Contact us --> F[Google Form]
```

## Folder structure

```text
EnglishFlow/
├── manifest.json          Permissions, popup, service worker, icons
├── popup/                 Compact interface; runs every module inside the popup
├── dashboard/             Full-page interface with sidebar navigation
├── pages/<module>/        One file per module, each exporting render()
├── scripts/               Shared logic and UI helpers
├── background/            Service worker that downloads RSS XML
├── data/                  Lesson content and source lists (JSON)
├── styles/                themes.css, global.css, components.css
├── assets/icons/          Toolbar PNGs and the Lucide licence
└── tests/test.mjs         Node tests for data and pure logic
```

## Pages and routing

Both interfaces use hash routes: `#/<page>/<detail>`, for example `#/grammar/nouns`.
`scripts/navigation.js` holds the module list. The host page imports
`pages/<page>/<page>.js` and calls:

```js
render(view, { state, detail, setTheme, reload })
```

`view` is a new empty element on every visit, so a slow page cannot draw over a newer one.
In the popup an empty hash shows the menu, and the last route is remembered.

| Module | Purpose | Data |
| --- | --- | --- |
| home | Progress dashboard | `grammar`, `vocabulary` |
| grammar | Lessons with flow chart, table, examples and practice | `grammar.json` |
| quiz | 5 or 10 question quizzes | `quiz.json` |
| conversations | Dialogues with hidden meanings | `conversations.json` |
| vocabulary | Daily words, favourites, practice quiz | `vocabulary.json` |
| sentence-builder | Put shuffled words in order | `sentences.json` |
| common-mistakes | Wrong and right sentences | `common-mistakes.json` + GitHub copy |
| phrasal-verbs | List grouped by particle | `phrasal-verbs.json` + UsingEnglish feed |
| idioms | List grouped by topic | `idioms.json` + UsingEnglish feed |
| reading | Passages with comprehension questions | `reading.json` |
| settings | Theme, level, goal, reset, privacy | — |

## Shared scripts

| File | Responsibility |
| --- | --- |
| `storage.js` | Read, repair and write learner data; queued writes; reset |
| `progress.js` | Record activities; streak, quiz statistics, daily item |
| `quiz-engine.js` | Shuffle, quiz session, scoring (no DOM) |
| `rss-service.js` | Parse, categorise, deduplicate and cache feeds |
| `remote.js` | Download, validate and merge online entries |
| `fresh.js` | The Refresh button and the reordering of lists |
| `data.js` | Load and cache bundled JSON |
| `navigation.js` | Module list and hash routes |
| `ui.js` | DOM helper, icons, buttons, cards, questions, Load more |
| `visuals.js` | Tables, flow charts, guide row, filter bar |
| `contact.js` | Footer and Contact us panel |
| `theme.js` | Light and dark theme |
| `icons.js` | Vendored Lucide icon shapes |

## Data flows

### Learning progress

1. A page calls a function in `progress.js`, such as `saveAttempt()`.
2. `storage.update()` reads the latest state, applies the change and saves it.
3. The dashboard calculates every figure from that saved state and the bundled content.

### RSS

1. `rss-service.js` asks the service worker for a feed **by id**.
2. The worker fetches only addresses listed in `rss-sources.json`, without cookies.
3. The page parses the XML with `DOMParser` (service workers do not have it).
4. Articles are categorised, deduplicated, sorted and cached.
5. A failed source keeps its earlier articles and shows its own error.

Feeds refresh only from the top Refresh button.

### Refresh button

Reloads the feeds, downloads the files listed in `remote.json`, picks a new list order
and redraws the current page. Bundled lessons change only when the JSON files do.

## Storage keys

| Key | Where | Contents |
| --- | --- | --- |
| `englishflow.progress` | `chrome.storage.local` | Preferences, lessons, quizzes, words, reading, activity |
| `englishflow.feed` | `chrome.storage.local` | Article metadata and per-source status |
| `englishflow.remote` | `chrome.storage.local` | Downloaded entries |
| `englishflow.theme` | `localStorage` | Theme copy, applied before first paint |
| `englishflow.compact` | `localStorage` | Small popup view |
| `englishflow.popup` | `localStorage` | Last popup screen |
| `englishflow.mix` | `localStorage` | List order seed |

"Reset learning progress" clears progress only; theme, level and goal are kept.

## Security and privacy

- Only the `storage` permission, plus host access for the UsingEnglish domain.
- Page text is added as text nodes, never as HTML. A test enforces this.
- Feed HTML is reduced to plain text, and only `http`/`https` links are used.
- Downloaded rows are checked for shape and length before use.
- No account, analytics or advertising. Progress is never uploaded.
- Google is contacted only when "Contact us" is opened.

## Extending

- **New module:** add it to `PAGES` in `navigation.js` and create `pages/<id>/<id>.js`.
- **New feed:** add it to `rss-sources.json`; a new domain also needs `host_permissions`.
- **New content:** edit the JSON in `data/`, then run `npm test`.
