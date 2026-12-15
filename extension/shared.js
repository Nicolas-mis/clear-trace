// Shared by background.js and popup.js.

export const DEFAULT_APP_URL = "http://localhost:3000";

// Storage layout (chrome.storage.local):
//   settings: { appUrl, token, deviceName, pairedAt }
//   queue:    [{ url, title, startedAt, durationS }]  finished visits not yet sent
//   sync:     { at, ok, message }                       last upload result
// chrome.storage.session:
//   current:  { tabId, url, title, startedAt }          the visit in progress

export async function getSettings() {
  const { settings } = await chrome.storage.local.get("settings");
  return { appUrl: DEFAULT_APP_URL, token: null, deviceName: null, pairedAt: null, ...settings };
}

export async function saveSettings(patch) {
  const current = await getSettings();
  await chrome.storage.local.set({ settings: { ...current, ...patch } });
}

// Only real web pages are tracked. chrome://, chrome-extension://, about:,
// file:, edge://, view-source:, devtools: and the New Tab page are ignored.
export function isTrackable(url) {
  return typeof url === "string" && /^https?:\/\//i.test(url);
}

// "https://my-app.vercel.app/anything" -> "https://my-app.vercel.app".
// Plain http is only allowed for localhost, so the device token is never
// sent unencrypted over the internet.
export function normalizeAppUrl(input) {
  let u;
  try {
    u = new URL(String(input).trim());
  } catch {
    return { error: "Enter a full address, like https://your-app.vercel.app" };
  }
  const local = u.hostname === "localhost" || u.hostname === "127.0.0.1";
  if (u.protocol === "https:" || (u.protocol === "http:" && local)) return { origin: u.origin };
  if (u.protocol === "http:") return { error: "Use https:// (http:// is only allowed for localhost)." };
  return { error: "The address must start with https:// or http://localhost" };
}

export function originPattern(origin) {
  const u = new URL(origin);
  return `${u.protocol}//${u.hostname}/*`; // host permissions ignore the port
}
