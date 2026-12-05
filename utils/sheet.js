// Reading matches back from the Google Sheet (phone app).
//
// The Apps Script answers {action: "list"} with { columns, rows }: the
// header of the sheet "Matches" and its data rows. entryFromRow() turns
// one row back into the summary format of matches.json (see summarize()
// in tennis.js), so the phone shows the same list and statistics as the
// watch. It is the inverse of the export columns in export.js; columns
// that are missing or empty (matches from before 0.6.0) become 0.
//
// Pure JS, no browser or hm* APIs (tested in Node).

import { FORMAT_EXPORT, STAT_COLUMNS } from "./export.js";
import { FORMATS } from "./tennis.js";

function num(v) {
  const n = Number(v);
  return isFinite(n) ? n : 0;
}

function str(v) {
  return v === undefined || v === null ? "" : String(v);
}

function formatKey(label) {
  const l = str(label).trim();
  const keys = Object.keys(FORMAT_EXPORT);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (FORMAT_EXPORT[k] === l || (FORMATS[k] && FORMATS[k].label === l) || k === l) return k;
  }
  return "bo3";
}

// "2026-11-20 14:30" (local time) -> ms; only used if the id is unusable.
function parseLocal(v) {
  const m = /^(\d{4})-(\d\d)-(\d\d)[ T](\d\d):(\d\d)/.exec(str(v));
  if (!m) return 0;
  return new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]).getTime();
}

export function entryFromRow(columns, row) {
  const get = (name) => {
    const i = columns.indexOf(name);
    return i < 0 ? undefined : row[i];
  };
  const id = num(get("id"));
  const status = str(get("status")) === "abgebrochen" ? "aborted" : "complete";
  const result = str(get("ergebnis"));
  const me = {};
  const opp = {};
  STAT_COLUMNS.forEach(([name, key]) => {
    me[key] = num(get(name + "_ich"));
    opp[key] = num(get(name + "_geg"));
  });
  const setsWon = { me: num(get("saetze_ich")), opp: num(get("saetze_geg")) };
  return {
    id,
    // the id is the start time in ms (watch and phone)
    date: id > 1e11 ? id : parseLocal(get("datum")),
    opponent: str(get("gegner")).trim(),
    format: formatKey(get("format")),
    ad: str(get("einstand")) !== "No-Ad",
    status,
    winner: status === "aborted" ? null : result === "Sieg" ? "me" : result === "Niederlage" ? "opp" : null,
    setsWon,
    setLine: str(get("stand")).trim(),
    nPoints: me.points + opp.points,
    me,
    opp,
  };
}

// All rows of a {columns, rows} answer; rows without id are skipped.
export function entriesFromSheet(data) {
  if (!data || !Array.isArray(data.columns) || !Array.isArray(data.rows)) return [];
  const out = [];
  for (let i = 0; i < data.rows.length; i++) {
    const e = entryFromRow(data.columns, data.rows[i]);
    if (e.id) out.push(e);
  }
  return out;
}

// One list, newest first: sheet entries, replaced by local ones with the
// same id (the phone knows its own matches best), without ids that are
// waiting to be deleted in the sheet.
export function mergeEntries(remote, local, deleted) {
  const byId = {};
  (remote || []).forEach((e) => (byId[e.id] = e));
  (local || []).forEach((e) => (byId[e.id] = e));
  const del = deleted || {};
  return Object.keys(byId)
    .map((k) => byId[k])
    .filter((e) => !del[e.id])
    .sort((a, b) => b.date - a.date);
}
