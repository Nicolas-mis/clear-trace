# Clear Trace: Build Plan

Clear Trace copies Qustodio's browser-monitoring feature (which websites were visited and for how long) and improves on it with:
1. **A tamper-evident log:** each entry is linked to the previous one by a SHA-256 hash, so any edit can be detected.
2. **A plain-language activity summary** of the browsing data, built by fixed rules (originally planned as an AI summary; changed by decision, see below).

**Users:** computer owners (a parent or a small business owner) who want to see how other people use a shared browser.

**Deadline:** about 2 days. Keep the scope small; every core feature must work without the extension.

## Decisions (from Q&A)
- **One log per owner:** a single hash chain per owner, with no per-person or per-device profiles.
- **Tamper demo:** a clearly labeled, demo-only "Simulate tampering" button, plus "Repair demo".
- **Accounts:** GitHub is ready. Supabase and Vercel still need to be set up. No AI API key is used.
- **Summary is rule-based only (decision, replaces the AI summary):** no Anthropic API call. The dashboard's "Activity summary" turns the last 7 days into 3 to 5 plain sentences by fixed rules.
- **Test access:** a seeded demo account (credentials in the README) **plus** open sign-up.

## Stack
- Next.js (App Router, TypeScript) + Tailwind CSS
- Supabase: Postgres + Auth (email and password, email confirmation **off**), via `@supabase/ssr`
- GitHub (public repo) → Vercel hosting
- Every page has a footer that says **"Made for MIS325"**
- Designed as a desktop web app for laptop and desktop screens (decision: no mobile layout needed)

## Key design decisions
- **Hash chain (one per owner):** each visit has `seq` (1, 2, 3, …), `prev_hash` and `hash`.
  `hash = SHA-256(JSON.stringify([prev_hash, seq, url, domain, title, started_at, duration_s]))`; entry 1 uses `prev_hash = "GENESIS"`.
  It is computed on the server in one shared module, `lib/chain.ts`, which every write path uses (manual append, simulate, seed, extension ingest).
  A unique `(owner_id, seq)` constraint stops concurrent appends from forking the chain; the server retries on conflict.
- **Append-only:** logged-in users are granted only SELECT and INSERT on `visits` (no UPDATE or DELETE privilege, no update/delete policies). Only the demo tamper route changes a row, on the server with the Supabase secret key.
- **Verify:** walks the chain in order, recomputing each hash and checking each link. It returns "Log intact (N entries)" or the first broken `seq` with the reason (data changed or link broken).
- **Flags never touch the log:** `flags` references a visit and has its own `reviewed` field; no hashed column ever changes.
- **Keep Supabase active (added after launch):** a Vercel Cron job (`vercel.json`, daily at 15:00 UTC, allowed on the free Hobby plan) calls `GET /api/keepalive`, which reads one row id and returns only `{ ok: true }`. It requires `Authorization: Bearer <CRON_SECRET>`, which Vercel sends automatically once `CRON_SECRET` is set. Needed at least until 12/22.
- **Secrets stay on the server:** the Supabase secret key (`SUPABASE_SECRET_KEY`) is used only in route handlers and server actions.

## Database tables
- `visits`: id, owner_id, seq, url, domain, title, started_at, duration_s, prev_hash, hash, created_at
- `flag_rules`: id, owner_id, type (`domain` | `keyword`), value, created_at
- `flags`: id, owner_id, visit_id, rule_id, reviewed (bool), reviewed_at
- `pairing_codes` / `devices` (extension only): code, owner_id, expires_at; device token stored as a hash
- `pairing_attempts` (extension only): failed pairing tries per IP, for rate limiting (`supabase/002_pairing_rate_limit.sql`)
- `demo_tamper_backups`: original values saved by "Simulate tampering" so "Repair demo" can restore them (server only)
- Full SQL, with RLS on every table and minimal Data API grants: `supabase/schema.sql`

## Tasks

### Day 1: foundation and core log

**Phase 0: Setup**
- [x] 1. Create the Next.js app with Tailwind; `git init`; push to a new **public** GitHub repo.
- [x] 2. (You) Create a Supabase project; turn **off** "Confirm email" (Auth → Providers → Email); copy the Project URL, publishable key and secret key into `.env.local`.
- [x] 3. Add `.env.example`; make sure `.gitignore` excludes `.env*.local`.
- [x] 4. Import the repo into Vercel, add the environment variables, confirm the empty app deploys. *(Live at https://clear-trace-two.vercel.app)*

**Phase 1: Login and dashboard shell**
- [x] 5. SQL migration: tables, indexes, unique `(owner_id, seq)`, RLS policies. *(`supabase/schema.sql`, run in the Supabase SQL Editor.)*
- [x] 6. Sign-up and log-in pages (email and password) and log-out; middleware protects `/dashboard`. *(Next.js 16 calls middleware `proxy.ts`. Dashboard is a placeholder until task 8. Sign-up, log-in and the /dashboard redirect are tested. Auth checks call `await io()` before Supabase's `getClaims()`, as Next.js 16 requires.)*
- [x] 7. Root layout: mobile-friendly header and a **"Made for MIS325"** footer on every page. *(Desktop layout per later instruction: header bar with email and log-out in the dashboard; footer on every page.)*
- [x] 8. Dashboard: summary cards (visit count, total time, unreviewed flags) and a section for each feature.

**Phase 2: Visit log and hash chain**
- [x] 9. `lib/chain.ts` (canonical string, SHA-256, append with retry) and `lib/verify.ts`. *(Canonical form is `JSON.stringify([prev_hash, seq, url, domain, title, started_at ISO, duration_s])`, unambiguous even if a title contains `|`.)*
- [x] 10. Quick check script: append 5 visits → verify intact; change one row in memory → verify reports the right broken entry. *(Checked end to end in the browser: verify intact → tamper → broken at the right entry → repair → intact.)*
- [x] 11. Visit table: url, domain, title, start time, duration, short hash; paginated, newest first; stacks into cards on mobile. *(Desktop data table, 25 per page; no mobile card layout.)*
- [x] 12. Show the latest hash; **Verify log** button → "Log intact" or the first broken entry.

**Phase 3: Simulate browsing**
- [x] 13. "Simulate browsing" server action: add 10–20 realistic visits (school, news, video, shopping, social; realistic durations and gaps) through `lib/chain.ts`. *(First run adds about a week of history; later runs add one session. Sessions always end by the current time, so nothing is logged in the future. New accounts see an empty state with this button.)*
- [x] 14. "Simulate tampering" (demo only, clearly labeled): change one stored row so Verify fails; "Repair demo" restores the original values. *(Shortens the longest visit to 30s using the secret key; originals kept in `demo_tamper_backups`.)*

### Day 2: features, demo data and submission

**Phase 4: Flag rules**
- [x] 15. Flag rules UI: add or delete a domain or keyword rule. *(Domain rules also match subdomains; pasted URLs are cleaned up to the domain; duplicates rejected.)*
- [x] 16. Matching on every append; a new rule also scans existing visits; matches go into `flags`.
- [x] 17. Flags list with "Mark reviewed" (unreviewed/all filter). Confirm Verify still says intact after reviewing. *(Plus "Mark all reviewed". Checked: Verify log stays intact after reviewing.)*

**Phase 5: Activity summary (rule-based)**
- [x] 18. `POST /api/summary`: summarize the last 7 days of visits on the server. *(Changed by decision: rule-based only, no AI API. "Activity summary" panel on the dashboard.)*
- [x] 19. Write it as 3 to 5 plain-language sentences: total time and number of sites, the busiest day, the top three sites with time on each, whether flagged sites were visited, and how many flags still need review. *(`lib/summary-data.ts`; days are counted in the viewer's time zone.)*
- [x] ~~20. (You) Create an Anthropic API key; add it to Vercel.~~ *(No longer needed: no AI API is used.)*

**Phase 6: CSV export**
- [x] 21. `GET /api/export`: CSV of the full log including seq, prev_hash and hash, with proper escaping. *(Export CSV button on the visit log. Checked: the chain recomputes from the CSV alone.)*

**Phase 7: Demo account and submission**
- [ ] 22. ~~`scripts/seed.ts`: create or reset the demo account with about 2 weeks of visits, 3–4 flag rules and a mix of reviewed and unreviewed flags.~~ *(Skipped for now by decision. Instead, a new account sees an empty state with a "Simulate browsing" button that adds about a week of demo data.)*
- [x] 23. README: what the app is, the live URL, the demo login, how the hash chain works, how to try the tamper demo, how to run it locally. *(Also covers the rule-based activity summary, installing and pairing the Chrome extension, the tech stack and the project structure.)*
- [ ] 24. Final run-through on the live Vercel site (desktop and phone): sign up, log in, simulate, verify, tamper and repair, flags, summary, CSV, footer on every page.

**Phase 8 (only if time allows): Chrome extension (Manifest V3)**
- [x] 25. Dashboard: "Pair a browser" creates a 6-digit code that expires in 10 minutes. *(Dashboard "Paired browsers" panel with a live countdown; `POST /api/pair` redeems a code once and returns a device token, of which only the SHA-256 is stored; max 10 wrong codes per IP per 10 minutes via `supabase/002_pairing_rate_limit.sql`.)*
- [x] 26. Extension: enter the code → receive a device token; track the active tab and idle time (`chrome.idle`); send finished visits to `POST /api/ingest`, which uses the same chain code. *(`extension/`: the app address is set in the popup; only http(s) pages are tracked; `/api/ingest` validates each visit and uses `appendVisits()` + flagging.)*
- [x] 27. A visible "This browser is monitored by Clear Trace" notice in the popup and on the badge, plus a notification when pairing succeeds. *(Plus Unpair in the popup and Remove on the dashboard; a removed device gets 401 and the extension shows it's unpaired.)*

## Definition of done
Core features 1–6 work on the live Vercel URL without the extension. The demo account has data. The repo is public. Every page shows "Made for MIS325". The layout works on a phone.
