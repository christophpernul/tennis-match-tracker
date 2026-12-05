// Sync with the Google Sheet via the Apps Script web app (apps-script/Code.gs):
//   1. pending deletes  -> {action: "delete", ids}
//   2. pending uploads  -> {columns, rows} (same format as the watch export)
//   3. read everything  -> {action: "list"} -> cache for list and statistics
// POST with a text/plain body needs no CORS preflight; Apps Script answers
// with a redirect to the JSON result, which fetch follows.
import { exportPayload, batches } from "../utils/export.js";
import { entriesFromSheet } from "../utils/sheet.js";
import * as store from "./store.js";

const TIMEOUT_MS = 25000;
const BATCH = 20;

let running = null;
const listeners = [];

export function onSyncChange(fn) {
  listeners.push(fn);
  return () => {
    const i = listeners.indexOf(fn);
    if (i >= 0) listeners.splice(i, 1);
  };
}

function notify() {
  listeners.slice().forEach((fn) => {
    try {
      fn();
    } catch (e) {
      // ignore
    }
  });
}

export function isSyncing() {
  return !!running;
}

export function isConfigured() {
  return !!store.loadSettings().url;
}

class SyncError extends Error {}

async function call(settings, payload) {
  const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), TIMEOUT_MS) : null;
  let res;
  try {
    res = await fetch(settings.url, {
      method: "POST",
      body: JSON.stringify({ token: settings.token, ...payload }),
      redirect: "follow",
      signal: ctrl ? ctrl.signal : undefined,
    });
  } catch (e) {
    throw new SyncError(navigator.onLine === false ? "Offline" : "Keine Verbindung zum Script (URL prüfen)");
  } finally {
    if (timer) clearTimeout(timer);
  }
  let data = null;
  try {
    data = await res.json();
  } catch (e) {
    throw new SyncError("Keine gültige Antwort (URL muss auf /exec enden)");
  }
  if (!data || !data.ok) {
    const err = data && data.error;
    if (err === "TOKEN") throw new SyncError("Token falsch");
    if (err === "BAD_REQUEST") throw new SyncError("Apps Script zu alt: Code.gs ersetzen und neue Version bereitstellen");
    throw new SyncError("Fehler im Script: " + (err || "unbekannt"));
  }
  return data;
}

async function run() {
  const settings = store.loadSettings();
  if (!settings.url) throw new SyncError("Keine Script-URL eingetragen");
  let sent = 0;
  let deleted = 0;

  const o = store.loadOutbox();
  const delIds = Object.keys(o.del).map(Number);
  if (delIds.length) {
    const r = await call(settings, { action: "delete", ids: delIds });
    deleted = r.deleted || 0;
    const now = store.loadOutbox();
    delIds.forEach((id) => delete now.del[id]);
    store.saveOutbox(now);
  }

  const up = store.loadOutbox().up;
  const pending = store.loadLocalIndex().filter((e) => up[e.id]);
  // oldest first, like the watch export
  pending.sort((a, b) => a.date - b.date);
  const parts = batches(pending, BATCH);
  for (let i = 0; i < parts.length; i++) {
    await call(settings, exportPayload(parts[i]));
    const now = store.loadOutbox();
    parts[i].forEach((e) => delete now.up[e.id]);
    store.saveOutbox(now);
    sent += parts[i].length;
  }

  const list = await call(settings, { action: "list" });
  const entries = entriesFromSheet(list);
  store.saveRemote(entries);
  return { sent, deleted, count: entries.length };
}

function stamp() {
  const d = new Date();
  const pad = (n) => (n < 10 ? "0" + n : String(n));
  return pad(d.getDate()) + "." + pad(d.getMonth() + 1) + ". " + pad(d.getHours()) + ":" + pad(d.getMinutes());
}

// Runs one sync at a time; a second call while one runs gets the same promise.
export function sync() {
  if (running) return running;
  running = (async () => {
    let info;
    try {
      const r = await run();
      let text = r.count + (r.count === 1 ? " Match im Sheet" : " Matches im Sheet");
      if (r.sent) text += ", " + r.sent + " gesendet";
      if (r.deleted) text += ", " + r.deleted + " gelöscht";
      info = { at: Date.now(), ok: true, text: stamp() + " " + text };
    } catch (e) {
      const msg = e instanceof SyncError ? e.message : String(e);
      info = { at: Date.now(), ok: false, text: stamp() + " Fehler: " + msg };
    }
    store.saveSyncInfo(info);
    return info;
  })();
  notify();
  running.finally(() => {
    running = null;
    notify();
  });
  return running;
}

// Number of matches still waiting for the sheet.
export function pendingCount() {
  const o = store.loadOutbox();
  return Object.keys(o.up).length + Object.keys(o.del).length;
}
