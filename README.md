# Clear Trace

**Live app:** https://clear-trace-two.vercel.app/

Clear Trace shows the owner of a shared computer (a parent, or a small business owner) which
websites were visited in its browser and for how long. It is inspired by the browser-monitoring
feature of parental-control apps like Qustodio, and improves on it in two ways:

1. **A tamper-evident log.** Every visit is linked to the one before it by a cryptographic hash, so
   if anyone edits an entry later, the app can detect it and show exactly where.
2. **A plain-language activity summary.** Instead of only tables of numbers, the dashboard can
   describe the last 7 days in a few short sentences.

Made for MIS325.

---

## Contents

- [Try it: demo login](#try-it-demo-login)
- [Features](#features)
- [How the hash chain works](#how-the-hash-chain-works)
- [Try the tamper demo](#try-the-tamper-demo)
- [The activity summary](#the-activity-summary)
- [Chrome extension (optional)](#chrome-extension-optional)
- [Run it locally](#run-it-locally)
- [Tech stack](#tech-stack)
- [Project structure](#project-structure)

---

## Try it: demo login

Open https://clear-trace-two.vercel.app/ and click **Log in**:

| | |
|---|---|
| **Email** | `cleartrace.demo@example.com` |
| **Password** | `12345678` |

The demo account already has about a week of browsing history, a flag rule and some flagged visits.
You can also **create your own account** with any email and password (no email confirmation). A new
account starts empty, with a **Simulate browsing** button that adds a week of realistic demo visits.

The app works fully without the Chrome extension: everything below can be tried with simulated data.

---

## Features

| Feature | What it does |
|---|---|
| **Visit log** | A table of every visit: site, page title, start time, duration and its hash. Newest first, 25 per page. |
| **Verify log** | Recomputes the whole hash chain and shows **"Log intact"** or the first entry that was changed. |
| **Simulate browsing** | Adds realistic fake visits (school, video, social, games, shopping…) through the same code real visits use. |
| **Tamper demo** | A clearly labeled demo panel that secretly edits one stored visit, so you can watch Verify catch it. |
| **Flag rules** | Flag visits to certain domains (like `tiktok.com`, including its subdomains) or with certain keywords in the URL or title. |
| **Review flags** | Flagged visits appear in their own list. **Mark reviewed** one at a time or all at once. |
| **Activity summary** | The last 7 days in 3 to 5 plain sentences, written by fixed rules (no AI). |
| **CSV export** | Downloads the full log as a spreadsheet file, including every hash. |
| **Chrome extension** | Optional: sends real visits from a Chrome browser, which shows a visible "monitored" notice. |

---

## How the hash chain works

Think of the log as a chain where every link is welded to the one before it.

- When a visit is saved, the server takes the visit's details (address, site, page title, start time
  and duration) **plus the fingerprint of the previous visit**, and runs them through **SHA-256**.
  The result is a 64-character fingerprint (the "hash") that is stored with the visit.
- The very first visit uses the word `GENESIS` in place of a previous fingerprint.
- A hash changes completely if even one character of its input changes. So if someone later edits a
  visit (for example, shortening a 49-minute visit to 30 seconds to hide it), that visit's details
  no longer match its stored fingerprint.
- To cover their tracks, they would have to recompute that visit's fingerprint. But that changes the
  "previous fingerprint" the next visit was built from, and so on, all the way to the newest entry,
  so the latest hash shown on the dashboard would change too.

**Verify log** walks the chain from the first visit to the last, recomputing every fingerprint and
checking every link. It reports either **"Log intact: N entries verified"** or the **first broken
entry** and why: its data was changed, it no longer points to the entry before it, or an entry is
missing.

Extra safeguards:

- **Append-only:** logged-in users can add and read visits but can't edit or delete them. The
  database itself refuses (Row Level Security plus table permissions in Supabase).
- **Flags don't touch the log:** marking a flag "reviewed" changes only the separate flags table,
  so it never breaks the chain.
- **Hashes are computed on the server**, never in the browser.
- **The CSV export includes every hash**, so the chain can be re-checked from the file alone.

---

## Try the tamper demo

The amber **Demo only: Tamper test** panel on the right of the dashboard shows the hash chain
catching an edit.

1. Click **Verify log** (top right of the dashboard). It says **"✓ Log intact"**.
2. Click **Simulate tampering**. The app reaches into the database directly, bypassing the app's
   normal rules (the way someone with database access might), and shortens the longest visit to
   30 seconds. The panel says which entry was changed.
3. Click **Verify log** again. It now says **"✗ Broken at entry #N"** and explains that the entry
   was changed after it was recorded. Click **View entry** to jump to it: the row is highlighted and
   marked **Tampered (demo)**.
4. Click **Repair demo** to put back the original values, then **Verify log** once more. It says
   **"Log intact"** again.

Only one entry can be tampered with at a time. Repair it before trying again.

---

## The activity summary

Click **Summarize last 7 days** in the **Activity summary** panel. The app writes 3 to 5 plain
sentences from your log, for example:

> Over the last 7 days, this browser was used for 21 hours and 4 minutes across 29 different
> websites. The busiest day was Saturday, December 12, with 6 hours and 1 minute of browsing. Most of
> the time went to youtube.com (about 4 hours), netflix.com (3 hours and 21 minutes) and
> docs.google.com (2 hours and 7 minutes). Flagged sites were visited 5 times, on tiktok.com. 3 of
> those flags still need your review.

It covers the total time and number of sites, the **busiest day**, the **top three sites** and the
time on each, whether **flagged sites** were visited, and how many **flags still need review**.

The summary is **rule-based**: the server builds it from your own data with fixed rules. No AI
service is used, no API key is needed, and nothing is sent outside the app. Days are counted in your
own time zone.

---

## Chrome extension (optional)

The [`extension/`](extension) folder holds a Manifest V3 Chrome extension that sends real visits
to your dashboard. A paired browser always shows that it's monitored: a green **ON** badge on the
extension icon, and **"This browser is monitored by Clear Trace"** at the top of its popup.

### Install it (load unpacked)

1. Download this repository: on GitHub, click **Code → Download ZIP** and unzip it (or `git clone`
   it).
2. In Chrome, open `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and choose the repository's **`extension`** folder.
4. Pin it: click the puzzle-piece icon in Chrome's toolbar, then the pin next to **Clear Trace**.

### Pair it with your account

1. Log in to Clear Trace. In the **Paired browsers** panel, click **Pair a browser**. A 6-digit code
   appears; it works once and expires in 10 minutes.
2. Click the **Clear Trace** extension icon and enter:
   - **App address:** `https://clear-trace-two.vercel.app` (or `http://localhost:3000` when running
     locally)
   - **Pairing code:** the 6 digits from the dashboard
3. Click **Pair this browser**, then **Allow** when Chrome asks for access to that address.
4. The badge turns green (**ON**) and a notification confirms the browser is now monitored. The
   browser appears under **Paired browsers** on the dashboard.

### What it records

- The page open in the active tab of the focused Chrome window: its address, page title, start time
  and how long it stayed open.
- A visit ends when you switch tabs or windows, go to another page, close the tab, leave Chrome, or
  are idle for 60 seconds (or lock the screen).
- It ignores visits shorter than 2 seconds, `chrome://` and other internal browser pages, and
  Incognito windows.
- Visits are sent about once a minute (or click **Sync now** in the popup). They go through the same
  hash-chain code, so **Verify log** covers them too.

### Unpair

Click **Remove** next to the browser on the dashboard, or **Unpair** in the extension popup. After
removal, the extension stops sending visits and shows that it's no longer paired.

---

## Run it locally

You need [Node.js](https://nodejs.org) 20 or later and a free [Supabase](https://supabase.com)
project.

1. **Get the code and install packages:**

   ```bash
   git clone https://github.com/Nicolas-mis/clear-trace.git
   cd clear-trace
   npm install
   ```

2. **Set up Supabase:**
   - In **Authentication**, open the **Email** sign-in provider and turn **off** "Confirm email".
   - In the **SQL Editor**, run [`supabase/schema.sql`](supabase/schema.sql), then
     [`supabase/002_pairing_rate_limit.sql`](supabase/002_pairing_rate_limit.sql). Both are safe to
     run again.

3. **Add your keys.** Copy `.env.example` to `.env.local` and fill in the values from your Supabase
   project (the **Connect** button, or **Project Settings → API Keys**):

   | Variable | Where it comes from |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | Project URL, like `https://abcd1234.supabase.co` |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key (`sb_publishable_…`) |
   | `SUPABASE_SECRET_KEY` | Secret key (`sb_secret_…`). **Server only**: never commit it. |
| `CRON_SECRET` | Optional locally. Any long random string (`openssl rand -hex 32`); protects `/api/keepalive`. |

   `.env.local` is ignored by git.

4. **Start the app** and open http://localhost:3000:

   ```bash
   npm run dev
   ```

Other commands: `npm run lint` checks the code, and `npm run build` makes a production build.

To deploy your own copy, import the repository into [Vercel](https://vercel.com) and add the same
three environment variables in the project's settings, plus `CRON_SECRET` (see below).

### Keeping the database active

Free Supabase projects pause after about a week without activity. [`vercel.json`](vercel.json)
defines a **Vercel Cron job** that calls `/api/keepalive` once a day. The route reads a single row id
and returns only `{ "ok": true }`. It only responds to Vercel's cron call, which carries the
`CRON_SECRET` environment variable as a password; any other request gets `401 Unauthorized`.

---

## Tech stack

| Part | Used for |
|---|---|
| [**Next.js**](https://nextjs.org) (App Router, TypeScript) | The web app: pages, server actions and API routes (`/api/ingest`, `/api/pair`, `/api/summary`, `/api/export`). Hashes are computed on the server. |
| [**Tailwind CSS**](https://tailwindcss.com) | Styling: a clean dashboard designed for laptop and desktop screens. |
| [**Supabase**](https://supabase.com) | Postgres database and email/password login. Row Level Security keeps each owner's data private and the log append-only. |
| [**Vercel**](https://vercel.com) | Hosting: https://clear-trace-two.vercel.app/ |
| **GitHub** | Public source code repository. |
| **Chrome extension** (Manifest V3, plain JavaScript) | Optional: sends real visits from a browser. |

---

## Project structure

```
app/                 Pages and API routes
  dashboard/         The dashboard, its panels and server actions
  api/               ingest, pair, summary and export endpoints
lib/
  chain.ts           Hash chain: compute and append (every write goes through here)
  verify.ts          Verify log: recompute the chain and find the first break
  simulate.ts        Realistic demo browsing
  flags.ts           Flag rules and matching
  summary-data.ts    Rule-based activity summary
supabase/            Database setup SQL (tables, security rules)
extension/           Chrome extension (Manifest V3)
PLAN.md              Build plan and task checklist
```
