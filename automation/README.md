# AI Daily Chronicle — n8n Automation

Importable workflow: **`ai-daily-chronicle-n8n-workflow.json`** (29 nodes, inactive on import).

Once a day at **06:30 Asia/Kolkata** it fetches tech news from five official
sources, normalizes/dedupes/categorizes/caps it into one edition of at most
**30 articles (max 8 per source)**, and POSTs it to a webhook. Default target
is a GitHub `repository_dispatch` on `syedr313/ai-daily-chronicle-live`, so a
GitHub Actions workflow in that repo can commit the edition and rebuild the
GitHub Pages site. (GitHub Pages itself cannot receive POSTs — it is static
hosting; the dispatch is the bridge.)

## Flow

```
Schedule 06:30 IST ─┐
Manual Trigger ─────┴→ Config
  ├→ Fetch Hacker News (Algolia API) ─→ Normalize ─┐
  ├→ Fetch Dev.to API ────────────────→ Normalize ─┤
  ├→ Fetch TechCrunch RSS ─→ Parse XML → Normalize ─┤
  ├→ Fetch The Verge Atom ─→ Parse XML → Normalize ─┼→ Merge (5 inputs)
  └→ Fetch Ars Technica RSS → Parse XML → Normalize ┘        ↓
                                                              Build Edition
        (each fetch error → "Source Failed" empty item → same Merge input)
                                                              ↓
                              Guard: articles ≥ 5 AND dryRun = false
                                ├─ true  → POST Edition Webhook → Log Published
                                │             └─ error → Handle → Stop and Error
                                └─ false → Log Edition Only (dry run / too few)
```

## Sources (official APIs/feeds only, no HTML scraping)

| Source | Endpoint | Notes |
|---|---|---|
| Hacker News | `https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=30` | No key. Keeps `points ≥ 50`; text posts link to the HN item. Summary is empty (Algolia provides none — none is invented). |
| Dev.to | `https://dev.to/api/articles?per_page=30&top=1` | No key for reads. Drops meta/discussion tags and `< 5` reactions. |
| TechCrunch | `https://techcrunch.com/feed/` | RSS. Short `description` only. |
| The Verge | `https://www.theverge.com/rss/index.xml` | Atom. Short summary only; full `content` discarded. |
| Ars Technica | `https://feeds.arstechnica.com/arstechnica/index` | RSS. Short `description` only; `content:encoded` discarded. |

Rules enforced in the Normalize/Build nodes: **https URLs only**, summaries
HTML-stripped and **≤ 280 characters**, every article carries `source`
attribution and links back to the original `url`, articles older than 48 h
dropped, dedupe by canonical URL (tracking params/`www.`/fragment stripped)
and by title fingerprint keeping the higher-scored copy, keyword
categorization into `AI | Security | Startups | Gadgets | Software | Science
| Business | Other`, rank = log-scaled score (HN/Dev.to) or recency (RSS),
per-source cap 8, total cap 30. One request per source per day with
`User-Agent: AI-Daily-Chronicle/1.0`.

## Edition payload

The edition object built by the workflow:

```json
{
  "date": "2026-12-26",
  "title": "AI Daily Chronicle — 26 December 2026",
  "articles": [
    { "title": "...", "url": "https://...", "source": "Hacker News",
      "category": "AI", "summary": "≤280 chars", "publishedAt": "ISO-8601 UTC",
      "score": 0 }
  ]
}
```

Default POST body (GitHub `repository_dispatch`):

```json
{ "event_type": "publish-edition",
  "client_payload": { "date": "...", "articleCount": 30, "edition": { "...": "edition above" } } }
```

Headers: `Accept: application/vnd.github+json`,
`X-GitHub-Api-Version: 2022-11-28`,
`Idempotency-Key: ai-daily-chronicle-<date>` (re-running the same day is safe
— the receiver should upsert by `date`), `x-webhook-secret: REPLACE_WITH_WEBHOOK_SECRET`
(placeholder for generic receivers; GitHub ignores it), and `Authorization`
from the Header Auth credential (below).

> GitHub note: `client_payload` is limited to 10 top-level properties and
> ~65 KB total. This payload has 3 properties; 30 short articles fit
> comfortably. Keep summaries capped — that is what keeps it under the limit.

## Setup (one-time)

1. **Import** the JSON into n8n (Workflows → Import from File, or CLI
   `n8n import:workflow --input=ai-daily-chronicle-n8n-workflow.json`).
   It imports **inactive**.
2. **Create the Authorization credential:** open the `POST — Edition Webhook`
   node → Credential for Header Auth → Create new:
   - Name: `Authorization`
   - Value: `Bearer <GitHub token>`
   The token needs permission to trigger `repository_dispatch` on
   `syedr313/ai-daily-chronicle-live` (fine-grained PAT scoped to that repo
   with Contents read/write, or a classic PAT with `repo`). **No token is
   stored in the workflow JSON** — it lives only in n8n's encrypted
   credential store.
3. **Check Config** (single place for settings):
   - `webhookUrl` — default `https://api.github.com/repos/syedr313/ai-daily-chronicle-live/dispatches`.
     For a generic receiver, change this URL, adjust the POST node's JSON
     body shape, and replace the `x-webhook-secret` header placeholder with
     the real shared secret (better: move it into its own Header Auth
     credential so it is not in plain node parameters).
   - `dryRun` — **ships `false`**, meaning a manual run really posts. Set it
     to `true` for a first test: the full edition lands in
     `Log — Edition Only` and nothing is sent.
   - `maxArticles` 30, `perSourceCap` 8, `minArticles` 5.
4. **Timezone** is already `Asia/Kolkata` in workflow settings (schedule
   timezone is workflow-level in n8n, not per-rule). Verify under
   Workflow Settings after import.
5. **Test staged:** Manual Trigger with `dryRun=true` → inspect
   `Build Edition` output (counts per source in `stats`, dedupe, categories,
   summary lengths) → set `dryRun=false` → run once → confirm HTTP 204 from
   GitHub and the Actions run in the live repo.
6. **Activate** only after a successful real post. The schedule fires only
   while n8n is running on an awake machine — for the local instance use the
   wake-run-exit pattern (`n8n execute --id=<workflow-id>` from a scheduled
   job) or host n8n 24×7 (e.g. Oracle Always Free).

## Error handling

- Every fetch and the POST: `retryOnFail` (3 tries, 5 s apart) **and** an
  error output wired to a handler (both halves — one without the other
  silently swallows failures in n8n).
- A dead source produces an empty-articles item into the same Merge input:
  the edition still publishes from the remaining sources, and
  `stats.errors` names the failed source. Merge `numberInputs` is **5** —
  do not lower it (the default 2 silently drops sources).
- Fewer than `minArticles` (5) articles → nothing posts; the run logs the
  edition and reason instead of publishing a broken/thin edition.
- Webhook failure after retries → `Handle — Webhook Failed` →
  `Stop and Error`, so the execution is marked failed. The edition remains
  in the `Build Edition` output for manual re-post; the idempotency key /
  date-keyed upsert makes re-posting safe.
- Recommended: add a separate Error Trigger workflow (email notification)
  and assign it under Workflow Settings → Error Workflow for unattended
  alerting. That assignment is a UI step.

## Verification status (2026-12-26, local n8n 2.50.20)

Actually run and proven:

- JSON parses; connection audit passes (every wire targets an existing node,
  every `continueErrorOutput` node has its error output wired, Merge has
  10 incoming wires / `numberInputs: 5`); no token-like strings in the file.
- Imported into the local instance **inactive** (workflow id
  `yUiFYNLWS35waRbw`, timezone `Asia/Kolkata` confirmed on re-export).
  Earlier test imports (`0p1s5i2qjSL83qac`, `rsIl6Sh53KJJJdUy`,
  `9MBJDFvRGoFICTOO`) are superseded test copies — safe to delete in the UI.
- A test copy (only changes: webhook URL → local mock receiver, auth off)
  was executed against **live sources** and POSTed a real edition to the
  mock: **30 articles** — Hacker News 8, Dev.to 8, TechCrunch 7,
  The Verge 5, Ars Technica 2 (normalized before caps: 12/9/20/10/20,
  zero source errors), all https, max summary 280 chars, payload
  11,993 bytes, correct `repository_dispatch` body shape and headers
  (`Idempotency-Key: ai-daily-chronicle-2026-12-26`).
- Two bugs were found by that test and fixed before delivery: the `URL`
  global is unavailable in this instance's task-runner sandbox (https check
  and URL canonicalization are now regex/string based), and TechCrunch
  returns 403 to the RSS Feed Read node (feeds are now fetched via HTTP
  Request with a descriptive User-Agent + XML node).

Not done: the shipped workflow was **not activated**, no real GitHub
dispatch was sent (needs the Header Auth credential with a real token),
and the schedule has not yet fired unattended.
