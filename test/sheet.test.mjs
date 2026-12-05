// Run: node --test test/
import { test } from "node:test";
import assert from "node:assert/strict";
import { newMatch, summarize, aggregate, listScore } from "../utils/tennis.js";
import { exportPayload } from "../utils/export.js";
import { entryFromRow, entriesFromSheet, mergeEntries } from "../utils/sheet.js";

function played(date, opponent, format, ad, aborted) {
  const m = newMatch(format, ad, "me", date, opponent);
  const pts = [
    { w: "me", c: "ace", s: 1 },
    { w: "opp", c: "ue", s: 2, h: "rh" },
    { w: "me", c: "winner", s: 1, h: "vh" },
    { w: "opp", c: "df", s: 2 },
    { w: "me", c: "fe", h: "vo" },
    { w: "opp", c: null },
  ];
  for (let i = 0; i < 30; i++) m.points.push({ ...pts[i % pts.length] });
  if (!aborted) while (!summarize(m).winner) m.points.push({ w: "me", c: null });
  m.aborted = !!aborted;
  return summarize(m);
}

// Through the sheet and back: everything the list and statistics need.
function roundTrip(e) {
  const p = exportPayload([e]);
  return entryFromRow(p.columns, p.rows[0]);
}

test("sheet row gives back the summary of a complete match", () => {
  const e = played(1763632800000, "Huber", "bo2", true, false);
  const back = roundTrip(e);
  assert.equal(back.id, e.id);
  assert.equal(back.date, e.date);
  assert.equal(back.opponent, "Huber");
  assert.equal(back.format, "bo2");
  assert.equal(back.ad, true);
  assert.equal(back.status, "complete");
  assert.equal(back.winner, e.winner);
  assert.deepEqual(back.setsWon, e.setsWon);
  assert.equal(listScore(back), listScore(e));
  assert.deepEqual(back.me, e.me);
  assert.deepEqual(back.opp, e.opp);
  assert.equal(back.nPoints, e.nPoints);
});

test("aborted No-Ad match keeps status, standing and format", () => {
  const e = played(1763632900000, "", "mtb", false, true);
  const back = roundTrip(e);
  assert.equal(back.status, "aborted");
  assert.equal(back.winner, null);
  assert.equal(back.ad, false);
  assert.equal(back.format, "mtb");
  assert.equal(back.opponent, "");
  assert.equal(listScore(back), listScore(e));
});

test("all formats survive the round trip", () => {
  ["bo1", "bo2", "bo3", "mtb"].forEach((f, i) => {
    assert.equal(roundTrip(played(1763632800000 + i, "X", f, true, true)).format, f);
  });
});

test("old rows without the 0.6.0 columns give zeros", () => {
  const e = played(1763632800000, "Alt", "bo3", true, false);
  const p = exportPayload([e]);
  const cut = p.columns.indexOf("aufschlag1_pkt_ich");
  const back = entryFromRow(p.columns.slice(0, cut), p.rows[0].slice(0, cut));
  assert.equal(back.me.points, e.me.points);
  assert.equal(back.me.serve1, 0);
  assert.equal(back.opp.winnerVo, 0);
  // empty cells of a sheet that has the columns
  const empty = p.rows[0].map((v, i) => (i >= cut ? "" : v));
  assert.equal(entryFromRow(p.columns, empty).me.bpWon, 0);
});

test("aggregate over sheet entries equals aggregate over summaries", () => {
  const list = [
    played(1763632800000, "A", "bo3", true, false),
    played(1763632900000, "B", "bo1", false, true),
    played(1763633000000, "C", "bo2", true, false),
  ];
  const p = exportPayload(list);
  const back = entriesFromSheet({ columns: p.columns, rows: p.rows });
  assert.deepEqual(aggregate(back), aggregate(list));
});

test("entriesFromSheet skips rows without id and bad answers", () => {
  assert.deepEqual(entriesFromSheet(null), []);
  assert.deepEqual(entriesFromSheet({ ok: false }), []);
  const p = exportPayload([played(1763632800000, "A", "bo3", true, true)]);
  const rows = p.rows.concat([p.columns.map(() => "")]);
  assert.equal(entriesFromSheet({ columns: p.columns, rows }).length, 1);
});

test("date falls back to the datum column for odd ids", () => {
  const e = entryFromRow(["id", "datum"], [5, "2026-11-20 14:30"]);
  assert.equal(e.date, new Date(2026, 10, 20, 14, 30).getTime());
});

test("mergeEntries: local replaces sheet, deleted ones are left out, newest first", () => {
  const remote = [
    { id: 1, date: 1, opponent: "sheet" },
    { id: 2, date: 2, opponent: "sheet" },
    { id: 3, date: 3, opponent: "sheet" },
  ];
  const local = [{ id: 2, date: 2, opponent: "local" }, { id: 4, date: 4, opponent: "local" }];
  const out = mergeEntries(remote, local, { 3: true });
  assert.deepEqual(out.map((e) => e.id), [4, 2, 1]);
  assert.equal(out[1].opponent, "local");
});
