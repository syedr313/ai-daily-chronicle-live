# AI Daily Chronicle

**Tomorrow's Intelligence, Today.** An automated daily tech newspaper,
published every morning at 06:30 IST and hosted free on GitHub Pages:
**https://syedr313.github.io/ai-daily-chronicle-live/**

## How it works

```
Hacker News ─┐
Dev.to ──────┤
TechCrunch ──┤   n8n automation        GitHub webhook          GitHub Pages
The Verge ───┼─► collect · dedupe ───► repository_dispatch ──► build + deploy
Ars Technica ┘   categorize · rank     (publish-edition)       static site
```

1. **Collect** — the n8n workflow in [`automation/`](automation/) fetches five
   sources in parallel from official APIs/RSS feeds only. One dead source
   never blocks the edition.
2. **Organize** — stories are deduplicated (canonical URL + title fingerprint),
   categorized into AI / Security / Startups / Gadgets / Software / Science /
   Business / Other, ranked, and capped (8 per source, 30 total).
3. **Publish** — n8n POSTs to the GitHub `repository_dispatch` webhook, which
   runs [`.github/workflows/daily-news.yml`](.github/workflows/daily-news.yml):
   it rebuilds the edition JSON with `scripts/fetch-news.mjs`, commits it to
   `public/data/`, and the push deploys the site via
   [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml).
   A 06:30 IST schedule in the same workflow is the safety net if n8n is offline.
4. **Read** — the React frontend renders `public/data/latest.json`; every past
   edition stays browsable under `/archive` and `/edition/YYYY-MM-DD`.

Content policy: headlines + short summaries only, always attributed and
linked back to the original publisher. No full-text scraping, ever.

## Local development

```sh
npm install
npm run fetch-news   # build today's edition into public/data/
npm test             # unit tests for the news pipeline
npm run dev          # http://localhost:5173/ai-daily-chronicle-live/
npm run build        # typecheck + production build (+ 404.html SPA fallback)
```

## Project layout

| Path | Purpose |
|---|---|
| `src/` | React + TypeScript frontend (no UI kit, custom editorial design) |
| `scripts/fetch-news.mjs` | Source fetchers, dedupe, categorization, edition writer |
| `scripts/fetch-news.test.mjs` | Pipeline unit tests (`node --test`) |
| `public/data/` | Generated editions (`latest.json`, `archive.json`, `editions/`) |
| `automation/` | Importable n8n workflow + setup guide |
| `.github/workflows/` | Daily publish webhook/schedule + Pages deploy |

## History

Rebuilt December 2026 from the original Lovable/Supabase prototype
(`syedr313/ai-daily-chronicle`, kept private as archive). The rebuild removed
all Lovable code and the Supabase backend — including an unauthenticated
publish webhook and an open database insert policy — in favour of a static,
database-free architecture with no secrets in the frontend and nothing to leak.
