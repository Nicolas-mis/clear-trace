import "server-only";
import { domainFromUrl, type VisitInput } from "./chain";

// Realistic fake browsing for demos. Durations are in seconds: [min, max].
type Site = { url: string; title: string; dur: [number, number]; weight: number };

const SITES: Site[] = [
  // School and work
  { url: "https://docs.google.com/document/d/1x9Q/edit", title: "History essay draft - Google Docs", dur: [600, 2400], weight: 6 },
  { url: "https://classroom.google.com/u/0/h", title: "Classes - Google Classroom", dur: [60, 300], weight: 5 },
  { url: "https://www.khanacademy.org/math/algebra2", title: "Algebra 2 | Khan Academy", dur: [300, 1500], weight: 4 },
  { url: "https://en.wikipedia.org/wiki/French_Revolution", title: "French Revolution - Wikipedia", dur: [120, 600], weight: 4 },
  { url: "https://en.wikipedia.org/wiki/Photosynthesis", title: "Photosynthesis - Wikipedia", dur: [90, 480], weight: 3 },
  { url: "https://www.quizlet.com/explanations", title: "Quizlet - Biology flashcards", dur: [180, 900], weight: 3 },
  { url: "https://mail.google.com/mail/u/0/#inbox", title: "Inbox (3) - Gmail", dur: [30, 240], weight: 5 },
  { url: "https://github.com/explore", title: "Explore GitHub", dur: [60, 400], weight: 2 },
  { url: "https://www.linkedin.com/feed/", title: "Feed | LinkedIn", dur: [60, 420], weight: 2 },
  // Search
  { url: "https://www.google.com/search?q=how+to+cite+a+website+mla", title: "how to cite a website mla - Google Search", dur: [10, 60], weight: 6 },
  { url: "https://www.google.com/search?q=weather+this+weekend", title: "weather this weekend - Google Search", dur: [5, 40], weight: 4 },
  { url: "https://www.google.com/search?q=best+free+games+online", title: "best free games online - Google Search", dur: [10, 60], weight: 2 },
  // Video and entertainment
  { url: "https://www.youtube.com/watch?v=Jt9p2", title: "Minecraft speedrun world record - YouTube", dur: [300, 1800], weight: 6 },
  { url: "https://www.youtube.com/watch?v=Ak4fe", title: "Crash Course Biology #3 - YouTube", dur: [480, 900], weight: 3 },
  { url: "https://www.netflix.com/browse", title: "Home - Netflix", dur: [600, 3000], weight: 3 },
  { url: "https://www.twitch.tv/directory", title: "Browse - Twitch", dur: [300, 1800], weight: 2 },
  { url: "https://open.spotify.com/", title: "Spotify - Web Player", dur: [300, 1800], weight: 2 },
  // Social
  { url: "https://www.reddit.com/r/gaming/", title: "r/gaming - Reddit", dur: [120, 1200], weight: 4 },
  { url: "https://www.instagram.com/", title: "Instagram", dur: [120, 900], weight: 4 },
  { url: "https://www.tiktok.com/foryou", title: "For You | TikTok", dur: [300, 2400], weight: 4 },
  { url: "https://discord.com/channels/@me", title: "Discord | Friends", dur: [120, 1500], weight: 3 },
  // Games
  { url: "https://www.roblox.com/games", title: "Charts - Roblox", dur: [600, 3000], weight: 3 },
  { url: "https://store.steampowered.com/", title: "Welcome to Steam", dur: [120, 600], weight: 2 },
  { url: "https://poki.com/en/g/subway-surfers", title: "Subway Surfers - Play Online Free Game", dur: [300, 1800], weight: 2 },
  // Shopping and news
  { url: "https://www.amazon.com/s?k=wireless+headphones", title: "Amazon.com : wireless headphones", dur: [120, 900], weight: 3 },
  { url: "https://www.ebay.com/b/Sneakers/15709", title: "Sneakers for sale | eBay", dur: [60, 600], weight: 2 },
  { url: "https://www.bbc.com/news", title: "Home - BBC News", dur: [60, 420], weight: 2 },
  { url: "https://www.espn.com/nba/scoreboard", title: "NBA Scoreboard - ESPN", dur: [60, 420], weight: 2 },
];

const TOTAL_WEIGHT = SITES.reduce((s, x) => s + x.weight, 0);

function rand(min: number, max: number) {
  return min + Math.random() * (max - min);
}

function pickSite(): Site {
  let r = Math.random() * TOTAL_WEIGHT;
  for (const s of SITES) {
    r -= s.weight;
    if (r <= 0) return s;
  }
  return SITES[0];
}

// One browsing session: `count` visits back to back, starting at `startMs`.
function session(startMs: number, count: number): { visits: VisitInput[]; endMs: number } {
  const visits: VisitInput[] = [];
  let t = startMs;
  let last: Site | null = null;
  for (let i = 0; i < count; i++) {
    let site = pickSite();
    if (site === last) site = pickSite(); // fewer exact repeats in a row
    const duration = Math.round(rand(site.dur[0], site.dur[1]));
    visits.push({
      url: site.url,
      domain: domainFromUrl(site.url),
      title: site.title,
      started_at: new Date(t).toISOString(),
      duration_s: duration,
    });
    t += duration * 1000 + Math.round(rand(3, 45)) * 1000; // small gap between tabs
    last = site;
  }
  return { visits, endMs: t };
}

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

// First run: about a week of history (1–3 sessions per day) so the dashboard
// has something meaningful to show. Later runs: one new session that ends
// around "now", starting after the last recorded visit so time order and
// chain order stay the same.
export function simulateBrowsing(opts: { nowMs: number; lastEndMs: number | null }): VisitInput[] {
  const { nowMs, lastEndMs } = opts;

  if (lastEndMs === null) {
    const all: VisitInput[] = [];
    const firstDay = new Date(nowMs - 7 * DAY);
    firstDay.setUTCHours(0, 0, 0, 0);
    let cursor = firstDay.getTime();
    for (let d = 0; d <= 7; d++) {
      const dayStart = firstDay.getTime() + d * DAY;
      const sessions = 1 + Math.floor(Math.random() * 3);
      for (let s = 0; s < sessions; s++) {
        // Sessions between ~14:00 and ~03:00 UTC (afternoon/evening in the US).
        const start = Math.max(cursor, dayStart + 14 * HOUR + s * 3 * HOUR + rand(0, 90) * 60_000);
        if (start > nowMs - 2 * HOUR) break;
        const { visits, endMs } = session(start, 5 + Math.floor(Math.random() * 8));
        all.push(...visits);
        cursor = endMs + 20 * 60_000;
      }
    }
    return all;
  }

  const count = 10 + Math.floor(Math.random() * 9); // 10–18 visits
  const typicalLength = count * 8 * 60_000;
  const start = Math.max(lastEndMs + 60_000, nowMs - typicalLength);
  return session(start, count).visits;
}
