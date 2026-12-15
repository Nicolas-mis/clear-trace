// Clear Trace background service worker (Manifest V3).
//
// Tracks the active tab of the focused window. A visit ends when the user
// switches tab or window, navigates, closes the tab, leaves Chrome, or goes
// idle / locks the screen. Finished visits are queued in storage and sent to
// <app>/api/ingest about once a minute. Only http(s) pages are tracked.
//
// MV3 service workers can be stopped at any time, so all state lives in
// chrome.storage and every listener is registered at the top level.

import { getSettings, isTrackable, saveSettings } from "./shared.js";

const IDLE_SECONDS = 60; // Chrome's minimum idle detection interval is 15s
const MIN_VISIT_SECONDS = 2; // ignore quick tab flips
const MAX_VISIT_SECONDS = 4 * 60 * 60; // cap one visit at 4h, then split
const BATCH = 100;
const MAX_QUEUE = 2000;

chrome.idle.setDetectionInterval(IDLE_SECONDS);

// Run state changes one at a time so events can't interleave.
let chain = Promise.resolve();
function serial(fn) {
  const run = chain.then(fn);
  chain = run.catch((e) => console.error("Clear Trace:", e));
  return run;
}

// ---- visit tracking -------------------------------------------------------

async function getCurrent() {
  const { current } = await chrome.storage.session.get("current");
  return current ?? null;
}

async function endCurrent(endMs) {
  const current = await getCurrent();
  if (!current) return;
  await chrome.storage.session.remove("current");
  const seconds = Math.round((endMs - current.startedAt) / 1000);
  if (seconds < MIN_VISIT_SECONDS) return;
  await enqueue({
    url: current.url,
    title: current.title ?? "",
    startedAt: new Date(current.startedAt).toISOString(),
    durationS: Math.min(seconds, MAX_VISIT_SECONDS),
  });
}

async function enqueue(visit) {
  const { queue = [] } = await chrome.storage.local.get("queue");
  queue.push(visit);
  // If the app is unreachable for a long time, keep the newest visits.
  await chrome.storage.local.set({ queue: queue.slice(-MAX_QUEUE) });
}

// End the visit in progress and start one for whatever is active now.
async function switchTo(nowMs) {
  await endCurrent(nowMs);

  const { token } = await getSettings();
  if (!token) return; // not paired: track nothing

  const idle = await chrome.idle.queryState(IDLE_SECONDS);
  if (idle !== "active") return;

  let win;
  try {
    win = await chrome.windows.getLastFocused();
  } catch {
    return;
  }
  if (!win?.focused || win.incognito) return;

  const [tab] = await chrome.tabs.query({ active: true, windowId: win.id });
  if (!tab || !isTrackable(tab.url)) return;

  await chrome.storage.session.set({
    current: { tabId: tab.id, url: tab.url, title: tab.title ?? "", startedAt: nowMs },
  });
}

chrome.tabs.onActivated.addListener(() => serial(() => switchTo(Date.now())));

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (!tab.active) return;
  if (changeInfo.url) {
    serial(() => switchTo(Date.now())); // navigated to a new page
  } else if (changeInfo.title) {
    serial(async () => {
      const current = await getCurrent();
      if (current && current.tabId === tabId && current.url === tab.url) {
        await chrome.storage.session.set({ current: { ...current, title: changeInfo.title } });
      }
    });
  }
});

chrome.tabs.onRemoved.addListener((tabId) =>
  serial(async () => {
    const current = await getCurrent();
    if (current?.tabId === tabId) await switchTo(Date.now());
  }),
);

// Fires with WINDOW_ID_NONE when Chrome loses focus to another app.
chrome.windows.onFocusChanged.addListener(() => serial(() => switchTo(Date.now())));

chrome.idle.onStateChanged.addListener((state) =>
  serial(async () => {
    if (state === "active") return switchTo(Date.now());
    // "idle" is reported IDLE_SECONDS after the last input: don't count that time.
    const current = await getCurrent();
    const end = state === "idle" ? Date.now() - IDLE_SECONDS * 1000 : Date.now();
    await endCurrent(Math.max(end, current?.startedAt ?? end));
  }),
);

// ---- upload ---------------------------------------------------------------

async function flush() {
  const { token, appUrl } = await getSettings();
  if (!token) return;
  const { queue = [] } = await chrome.storage.local.get("queue");
  if (queue.length === 0) return;

  const batch = queue.slice(0, BATCH);
  let res;
  try {
    res = await fetch(`${appUrl}/api/ingest`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ visits: batch }),
    });
  } catch {
    await setSync(false, `Can't reach ${appUrl}. Visits are saved and will be sent later.`);
    return;
  }

  const data = await res.json().catch(() => ({}));
  if (res.ok) {
    // Remove exactly what was sent (more may have been queued meanwhile).
    const { queue: latest = [] } = await chrome.storage.local.get("queue");
    await chrome.storage.local.set({ queue: latest.slice(batch.length) });
    await setSync(true, `Sent ${data.accepted ?? batch.length} visits.`);
    if (latest.length > batch.length) await flush();
  } else if (res.status === 401) {
    await saveSettings({ token: null, pairedAt: null });
    await chrome.storage.session.remove("current");
    await setSync(false, "This browser was unpaired from the dashboard.");
    await updateBadge();
  } else {
    await setSync(false, data.error ?? `Upload failed (HTTP ${res.status}). Will retry.`);
  }
}

async function setSync(ok, message) {
  await chrome.storage.local.set({ sync: { at: Date.now(), ok, message } });
}

// Every minute: send queued visits, and split very long visits so they are
// not lost if Chrome is closed while a tab is still open.
chrome.alarms.create("tick", { periodInMinutes: 1 });
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name !== "tick") return;
  serial(async () => {
    const current = await getCurrent();
    if (current && Date.now() - current.startedAt > 15 * 60_000) await switchTo(Date.now());
  }).then(() => serial(flush));
});

// ---- "this browser is monitored" notice -------------------------------------

async function updateBadge() {
  const { token } = await getSettings();
  if (token) {
    await chrome.action.setBadgeText({ text: "ON" });
    await chrome.action.setBadgeBackgroundColor({ color: "#15803d" });
    await chrome.action.setTitle({ title: "This browser is monitored by Clear Trace" });
  } else {
    await chrome.action.setBadgeText({ text: "" });
    await chrome.action.setTitle({ title: "Clear Trace (not paired)" });
  }
}

// ---- messages from the popup --------------------------------------------

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === "paired") {
    serial(async () => {
      await updateBadge();
      await switchTo(Date.now());
      chrome.notifications.create({
        type: "basic",
        iconUrl: "icons/icon128.png",
        title: "This browser is now monitored",
        message: "Clear Trace records which websites are visited here and for how long.",
      });
    }).then(() => sendResponse({ ok: true }));
    return true;
  }
  if (msg?.type === "unpaired") {
    serial(async () => {
      await chrome.storage.session.remove("current");
      await chrome.storage.local.set({ queue: [] });
      await updateBadge();
    }).then(() => sendResponse({ ok: true }));
    return true;
  }
  if (msg?.type === "sync-now") {
    serial(() => switchTo(Date.now()))
      .then(() => serial(flush))
      .then(() => sendResponse({ ok: true }));
    return true;
  }
  return false;
});

chrome.runtime.onInstalled.addListener(() => serial(updateBadge));
chrome.runtime.onStartup.addListener(() => serial(() => updateBadge().then(() => switchTo(Date.now()))));
