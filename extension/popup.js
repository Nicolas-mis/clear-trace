import {
  DEFAULT_APP_URL,
  getSettings,
  normalizeAppUrl,
  originPattern,
  saveSettings,
} from "./shared.js";

const $ = (id) => document.getElementById(id);

async function render() {
  const settings = await getSettings();
  const paired = Boolean(settings.token);

  $("notice").hidden = !paired;
  $("not-monitored").hidden = paired;
  $("paired").hidden = !paired;
  $("pair-form").hidden = paired;

  if (!paired) {
    if (!$("app-url").value) $("app-url").value = settings.appUrl || DEFAULT_APP_URL;
    return;
  }

  const { queue = [], sync } = await chrome.storage.local.get(["queue", "sync"]);
  const { current } = await chrome.storage.session.get("current");
  $("paired-app").textContent = settings.appUrl;
  $("tracking").textContent = current ? new URL(current.url).hostname : "nothing (no web page in focus)";
  $("queued").textContent = `${queue.length} ${queue.length === 1 ? "visit" : "visits"}`;
  $("sync").textContent = sync
    ? `${new Date(sync.at).toLocaleTimeString()}: ${sync.message}`
    : "not yet";
}

function say(text, kind = "") {
  $("message").textContent = text;
  $("message").className = kind;
}

function deviceName() {
  const platform = navigator.userAgentData?.platform || navigator.platform || "";
  return platform ? `Chrome on ${platform}` : "Chrome browser";
}

$("pair-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const { origin, error } = normalizeAppUrl($("app-url").value);
  if (error) return say(error, "error");

  const code = $("code").value.replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) return say("Enter the 6-digit code from the dashboard.", "error");

  // Ask for permission to talk to this app address only. Must run right
  // after the click, before other awaits.
  let granted;
  try {
    granted = await chrome.permissions.request({ origins: [originPattern(origin)] });
  } catch (e) {
    return say(`Permission error: ${e.message}`, "error");
  }
  if (!granted) return say("Clear Trace needs permission to reach the app address.", "error");

  $("pair").disabled = true;
  say("Pairing…");
  try {
    const res = await fetch(`${origin}/api/pair`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, deviceName: deviceName() }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.token) {
      say(data.error || `Pairing failed (HTTP ${res.status}).`, "error");
      return;
    }
    await saveSettings({
      appUrl: origin,
      token: data.token,
      deviceName: data.deviceName,
      pairedAt: Date.now(),
    });
    await chrome.storage.local.set({ queue: [], sync: null });
    await chrome.runtime.sendMessage({ type: "paired" });
    $("code").value = "";
    say("Paired. This browser is now monitored.", "ok");
    await render();
  } catch {
    say(`Can't reach ${origin}. Check the address and that the app is running.`, "error");
  } finally {
    $("pair").disabled = false;
  }
});

$("sync-now").addEventListener("click", async () => {
  $("sync-now").disabled = true;
  say("Syncing…");
  await chrome.runtime.sendMessage({ type: "sync-now" });
  const { sync } = await chrome.storage.local.get("sync");
  say(sync?.message ?? "Nothing to send yet.", sync?.ok === false ? "error" : "ok");
  $("sync-now").disabled = false;
  await render();
});

$("unpair").addEventListener("click", async () => {
  if (!confirm("Stop monitoring this browser? Visits not yet sent will be discarded.")) return;
  const { token, appUrl } = await getSettings();
  // Tell the app to delete this device (best effort), then forget the token.
  try {
    await fetch(`${appUrl}/api/pair`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    // Offline: the owner can still remove it on the dashboard.
  }
  await saveSettings({ token: null, pairedAt: null });
  await chrome.runtime.sendMessage({ type: "unpaired" });
  say("Unpaired. This browser is no longer monitored.", "ok");
  await render();
});

chrome.storage.onChanged.addListener(() => render());
render();
