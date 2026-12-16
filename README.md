# Clear Trace

A browser-activity monitor for a shared computer: which websites were visited, and for how long, in a
**tamper-evident log** (each entry stores a SHA-256 hash of the previous entry plus its own data).
Made for MIS325. Built with Next.js, Supabase and Vercel.

**Live app:** https://clear-trace-two.vercel.app

The dashboard's **Activity summary** describes the last 7 days in 3 to 5 plain sentences (busiest
day, top three sites, flagged visits, flags left to review). It is **rule-based**: the app writes it
from your own log with fixed rules, and no AI service or API key is involved.

> The full README (demo login, how the hash chain works) is PLAN.md task 23.

## Run it locally

1. Copy `.env.example` to `.env.local` and fill in your Supabase values.
2. In Supabase → **SQL Editor**, run `supabase/schema.sql`, then `supabase/002_pairing_rate_limit.sql`.
3. Start the app and open http://localhost:3000:

```bash
npm install
npm run dev
```

## Chrome extension (optional)

The app works fully without it: use **Simulate browsing** on the dashboard for demo data. The
extension in [`extension/`](extension) sends real visits from a Chrome browser. That browser shows a
green **ON** badge, and its popup says **"This browser is monitored by Clear Trace"**.

**Load it unpacked**

1. In Chrome, go to `chrome://extensions` and turn on **Developer mode** (top right).
2. Click **Load unpacked** and choose this repo's `extension` folder.
3. Pin the extension: puzzle-piece icon in the toolbar → pin **Clear Trace**.

**Pair it with your account**

1. On the Clear Trace dashboard, click **Pair a browser**. A 6-digit code appears (valid 10 minutes).
2. Click the Clear Trace extension icon. Enter the **app address** (your Vercel URL, e.g.
   `https://your-app.vercel.app`, or `http://localhost:3000` for testing) and the code.
3. Click **Pair this browser** and allow access to that address when Chrome asks.

**What it records:** the active tab of the focused Chrome window (URL, page title, start time,
duration). A visit ends when you switch tabs or windows, navigate, close the tab, leave Chrome, or
are idle for 60 seconds or lock the screen. Visits shorter than 2 seconds are ignored, and so are
`chrome://` and other internal browser pages. Visits are sent about once a minute. The extension
doesn't run in Incognito unless you allow it.

**Unpair:** click **Remove** next to the browser on the dashboard, or **Unpair** in the extension popup.
After editing extension files, click the reload icon on its card in `chrome://extensions`.
