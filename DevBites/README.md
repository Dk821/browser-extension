# DevBites – Daily Tech Learning

A Chrome and Edge extension (Manifest V3) for short daily tech lessons. Plain HTML, CSS and JavaScript: no build step, no backend, no account, no tracking.

## Install

1. Open `chrome://extensions` or `edge://extensions`.
2. Turn on **Developer mode**.
3. Choose **Load unpacked** and select this `DevBites` folder.

## Features

- Dashboard: today's lesson, streak, progress, daily quiz, recommendations, recent lessons
- 100 offline lessons in 10 categories, with search and bookmarks
- Offline quizzes; AI quizzes with 5 or 10 questions and three levels
- Flashcards, interview questions and six career roadmaps
- AI tutor with follow-up questions (optional)
- Tech news from public feeds (optional, permission asked per site)

## AI features (optional)

Add your own [OpenRouter](https://openrouter.ai/keys) key under **Profile**, then **Test connection**. The default model is `openrouter/free`; **Refresh models** lists others. Free models have rate limits, and paid models use your OpenRouter credits.

The key is stored in `chrome.storage.local`, which is not encrypted, and is sent only to `openrouter.ai`. Only what you type or choose to ask about is sent.

## Offline

Lessons, flashcards, offline quizzes, roadmaps, interview model answers, quiz history and progress work without a connection. AI and news need one.

## Permissions

| Permission | Why |
|---|---|
| `storage` | Progress and settings |
| `https://openrouter.ai/*` | AI features |
| Feed sites (optional) | Requested only when you open that news topic |

## Layout

```
popup.html, popup.css, popup.js   shell and navigation
background.js                     records install time only
src/pages/                        one file per screen
src/services/                     storage, lessons, quiz, openrouter, news
src/components/, src/utils/       shared UI, Markdown, validation
src/data/                         lessons, categories, interview and roadmap JSON
```

## Adding a lesson

Add an object to `src/data/lessons/<category>.json` with `id` (`<category>-<number>`, unique), `title`, `explanation`, `example`, `useCase`, `points`, `pros`, `cons` and `related`.

Icons follow the style of [Lucide](https://lucide.dev) (ISC licence).
