# Architecture & Security Notes

## Why static + GitHub-native (no Supabase, no Lovable)
The prototype's backend was a Lovable Cloud Supabase project with:
- an unauthenticated `receive-publication` edge function (anyone could publish),
- an RLS insert policy `WITH CHECK (true)` (anyone could insert via PostgREST),
- a committed `.env`, and a frontend/backend contract mismatch on `edition`.

A daily newspaper does not need a database. Editions are immutable JSON files
in git: versioned, backed up, diffable, free forever, and impossible to deface
without repo write access. The only credential in the whole system is the
GitHub token n8n uses to fire the `repository_dispatch` webhook, scoped to
this one repository.

## Webhook contract
```
POST https://api.github.com/repos/syedr313/ai-daily-chronicle-live/dispatches
Authorization: Bearer <fine-grained PAT, this repo only, Contents: write>
Accept: application/vnd.github+json
{ "event_type": "publish-edition",
  "client_payload": { "source": "n8n", "date": "2026-12-26", "articleCount": 30 } }
```
GitHub returns `204 No Content` on success. The workflow re-fetches sources
server-side, so a forged payload cannot inject content — at worst it triggers
an extra rebuild of real news. That is the security model: the webhook carries
no content, only a signal.

## Failure behaviour
- One source down → edition publishes without it (per-source isolation).
- All sources down / fewer than 5 stories → workflow fails loudly, yesterday's
  edition stays live. The site never shows a broken or empty front page.
- n8n offline → the 06:30 IST Actions schedule publishes anyway.
- Duplicate triggers → idempotent: same-day edition file is overwritten,
  archive entry replaced, no duplicate commits if data is unchanged.

## GitHub Pages specifics
- Public repo (free Pages requires it); the old private prototype repo with
  the committed `.env` in its history is never made public.
- Vite `base: /ai-daily-chronicle-live/`, React Router `basename` from
  `import.meta.env.BASE_URL`, `dist/404.html` copy of `index.html` for
  deep-link refreshes.
