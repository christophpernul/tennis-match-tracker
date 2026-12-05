// Phone storage (localStorage), same model as utils/storage.js on the watch:
//   tt.match      current/last match (config + point list)
//   tt.index      archive: summaries of the matches tracked on the phone
//   tt.m_<id>     full archived match incl. point list
//   tt.remote     cached summaries from the Google Sheet (watch + phone)
//   tt.outbox     { up: {id: true}, del: {id: true} } waiting for the sheet
//   tt.settings   { url, token } of the Apps Script web app
//   tt.syncinfo   result of the last sync
import { summarize, upsertEntry } from "../utils/tennis.js";
import { mergeEntries } from "../utils/sheet.js";

const P = "tt.";

function read(key, fallback) {
  try {
    const v = localStorage.getItem(P + key);
    return v === null ? fallback : JSON.parse(v);
  } catch (e) {
    return fallback;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(P + key, JSON.stringify(value));
    return true;
  } catch (e) {
    return false;
  }
}

function remove(key) {
  try {
    localStorage.removeItem(P + key);
  } catch (e) {
    // ignore
  }
}

// ---------- current match ----------

export function saveMatch(match) {
  return write("match", match);
}

export function loadMatch() {
  const m = read("match", null);
  return m && Array.isArray(m.points) ? m : null;
}

// ---------- archive ----------

export function loadLocalIndex() {
  const list = read("index", []);
  return Array.isArray(list) ? list : [];
}

export function loadFullMatch(id) {
  return read("m_" + id, null);
}

export function loadOutbox() {
  const o = read("outbox", null) || {};
  return { up: o.up || {}, del: o.del || {} };
}

export function saveOutbox(o) {
  write("outbox", o);
}

export function archiveMatch(match) {
  const summary = { ...summarize(match), src: "phone" };
  const okFile = write("m_" + match.id, match);
  const okIndex = write("index", upsertEntry(loadLocalIndex(), summary));
  const o = loadOutbox();
  o.up[match.id] = true;
  delete o.del[match.id];
  saveOutbox(o);
  return okFile && okIndex;
}

// Undo of the match point: the match is open again. If it already went
// to the sheet, the sheet row is removed at the next sync.
export function unarchiveMatch(id) {
  const list = loadLocalIndex();
  const rest = list.filter((e) => e.id !== id);
  if (rest.length === list.length) return;
  write("index", rest);
  remove("m_" + id);
  const o = loadOutbox();
  if (o.up[id]) delete o.up[id];
  else o.del[id] = true;
  saveOutbox(o);
}

// Deletes a match for good, on the phone and (next sync) in the sheet.
export function deleteMatch(id) {
  write("index", loadLocalIndex().filter((e) => e.id !== id));
  remove("m_" + id);
  const cur = loadMatch();
  if (cur && cur.id === id) remove("match");
  const r = loadRemote();
  write("remote", { ...r, entries: r.entries.filter((e) => e.id !== id) });
  const o = loadOutbox();
  delete o.up[id];
  o.del[id] = true;
  saveOutbox(o);
}

// ---------- sheet cache ----------

export function loadRemote() {
  const r = read("remote", null) || {};
  return { entries: Array.isArray(r.entries) ? r.entries : [], at: r.at || 0 };
}

export function saveRemote(entries) {
  write("remote", { entries, at: Date.now() });
}

// Everything the list shows: sheet (watch + phone) and local matches.
export function allEntries() {
  return mergeEntries(loadRemote().entries, loadLocalIndex(), loadOutbox().del);
}

// ---------- settings ----------

export function loadSettings() {
  const s = read("settings", null) || {};
  return { url: (s.url || "").trim(), token: (s.token || "").trim() };
}

export function saveSettings(s) {
  write("settings", { url: (s.url || "").trim(), token: (s.token || "").trim() });
}

export function loadSyncInfo() {
  return read("syncinfo", null) || { at: 0, ok: false, text: "" };
}

export function saveSyncInfo(info) {
  write("syncinfo", info);
}
