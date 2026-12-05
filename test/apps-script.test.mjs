// Runs apps-script/Code.gs against an in-memory fake of the Sheets API.
// Run: node --test test/
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { newMatch, summarize } from "../utils/tennis.js";
import { exportPayload } from "../utils/export.js";

class FakeSheet {
  constructor() {
    this.cells = []; // rows of arrays, 0-based
    this.frozen = 0;
    this.maxRows = 1000;
  }
  getLastRow() {
    return this.cells.length;
  }
  getLastColumn() {
    return this.cells.reduce((m, r) => Math.max(m, r.length), 0);
  }
  getMaxRows() {
    return this.maxRows;
  }
  setFrozenRows(n) {
    this.frozen = n;
  }
  deleteRow(row) {
    this.cells.splice(row - 1, 1);
  }
  getRange(row, col, nRows = 1, nCols = 1) {
    const sheet = this;
    return {
      getValues() {
        const out = [];
        for (let r = 0; r < nRows; r++) {
          const line = sheet.cells[row - 1 + r] || [];
          const vals = [];
          for (let c = 0; c < nCols; c++) vals.push(line[col - 1 + c] ?? "");
          out.push(vals);
        }
        return out;
      },
      setValues(values) {
        assert.equal(values.length, nRows);
        values.forEach((vals, r) => {
          assert.equal(vals.length, nCols);
          const idx = row - 1 + r;
          while (sheet.cells.length <= idx) sheet.cells.push([]);
          vals.forEach((v, c) => (sheet.cells[idx][col - 1 + c] = v));
        });
      },
      setValue(v) {
        this.setValues([[v]]);
      },
      setNumberFormat() {},
    };
  }
}

function loadScript(sheet, token) {
  const src = fs.readFileSync(new URL("../apps-script/Code.gs", import.meta.url), "utf8");
  const ctx = {
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ({ getSheetByName: () => sheet, insertSheet: () => sheet }),
    },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    ContentService: {
      MimeType: { JSON: "json" },
      createTextOutput: (s) => ({ setMimeType: () => ({ body: s }) }),
    },
  };
  vm.createContext(ctx);
  vm.runInContext(src.replace('var TOKEN = "HIER-GEHEIMES-WORT-EINTRAGEN";', `var TOKEN = ${JSON.stringify(token)};`), ctx);
  return (payload) => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(payload) } }).body);
}

function entry(date, opponent, mePoints) {
  const m = newMatch("bo3", true, "me", date, opponent);
  for (let i = 0; i < mePoints; i++) m.points.push({ w: "me", c: null });
  m.aborted = true;
  return summarize(m);
}

test("creates header, appends rows, updates by id", () => {
  const sheet = new FakeSheet();
  const post = loadScript(sheet, "geheim");
  const p1 = exportPayload([entry(1000, "Huber", 4), entry(2000, "Maier", 2)]);

  let res = post({ token: "geheim", ...p1 });
  assert.deepEqual(res, { ok: true, added: 2, updated: 0 });
  assert.deepEqual(sheet.cells[0], p1.columns);
  assert.equal(sheet.cells.length, 3);
  assert.equal(sheet.frozen, 1);
  const col = (name) => p1.columns.indexOf(name);
  assert.equal(sheet.cells[1][col("gegner")], "Huber");

  // Same matches again (one changed) + a new one: no duplicates.
  const p2 = exportPayload([entry(1000, "Huber", 8), entry(3000, "Berger", 1)]);
  res = post({ token: "geheim", ...p2 });
  assert.deepEqual(res, { ok: true, added: 1, updated: 1 });
  assert.equal(sheet.cells.length, 4);
  assert.equal(sheet.cells[1][col("punkte_ich")], 8);
  assert.equal(sheet.cells[3][col("gegner")], "Berger");
});

test("wrong token is rejected and nothing is written", () => {
  const sheet = new FakeSheet();
  const post = loadScript(sheet, "geheim");
  const res = post({ token: "falsch", ...exportPayload([entry(1, "X", 1)]) });
  assert.deepEqual(res, { ok: false, error: "TOKEN" });
  assert.equal(sheet.cells.length, 0);
});

test("same match twice in one request gives one row", () => {
  const sheet = new FakeSheet();
  const post = loadScript(sheet, "t");
  const res = post({ token: "t", ...exportPayload([entry(5, "A", 1), entry(5, "A", 3)]) });
  assert.deepEqual(res, { ok: true, added: 1, updated: 0 });
  assert.equal(sheet.cells.length, 2);
});

test("new columns from a newer app version are appended to the header", () => {
  const sheet = new FakeSheet();
  const post = loadScript(sheet, "t");
  post({ token: "t", columns: ["id", "a"], rows: [[1, "x"]] });
  const res = post({ token: "t", columns: ["id", "a", "b"], rows: [[2, "y", "z"]] });
  assert.equal(res.ok, true);
  assert.deepEqual(sheet.cells[0], ["id", "a", "b"]);
  assert.deepEqual(sheet.cells[2], [2, "y", "z"]);
});

test("list returns header and rows for the phone app", () => {
  const sheet = new FakeSheet();
  const post = loadScript(sheet, "t");
  assert.deepEqual(post({ token: "t", action: "list" }), { ok: true, columns: [], rows: [] });
  const p = exportPayload([entry(1000, "Huber", 4), entry(2000, "Maier", 2)]);
  post({ token: "t", ...p });
  const res = post({ token: "t", action: "list" });
  assert.equal(res.ok, true);
  assert.deepEqual(res.columns, p.columns);
  assert.deepEqual(res.rows, p.rows);
  assert.deepEqual(post({ token: "x", action: "list" }), { ok: false, error: "TOKEN" });
});

test("delete removes the rows of the given ids", () => {
  const sheet = new FakeSheet();
  const post = loadScript(sheet, "t");
  post({ token: "t", ...exportPayload([entry(1000, "A", 1), entry(2000, "B", 1), entry(3000, "C", 1)]) });
  assert.deepEqual(post({ token: "t", action: "delete", ids: [1000, 3000, 999] }), { ok: true, deleted: 2 });
  const res = post({ token: "t", action: "list" });
  assert.deepEqual(res.rows.map((r) => r[0]), [2000]);
  assert.deepEqual(post({ token: "t", action: "delete" }), { ok: false, error: "BAD_REQUEST" });
  assert.deepEqual(post({ token: "x", action: "delete", ids: [2000] }), { ok: false, error: "TOKEN" });
  assert.equal(sheet.cells.length, 2);
});

// ---------- Statistik-Blatt (setupStatistik) ----------

// Records values/formulas per cell; every other Sheets method is a
// chainable no-op, so styling calls need no fake of their own.
function chainable(base) {
  const p = new Proxy(base, {
    get(t, k) {
      if (k in t) return t[k];
      return () => p;
    },
  });
  return p;
}

function parseA1(a1) {
  const m = a1.match(/^([A-Z]+)(\d+)(?::([A-Z]+)(\d*))?$/);
  const num = (s) => [...s].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
  return { row: +m[2], col: num(m[1]) };
}

function colName(n) {
  let s = "";
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = (n - m - 1) / 26;
  }
  return s;
}

function statsEnv(header, { ui = false } = {}) {
  const sheets = new Map();
  const cells = {}; // "Sheet!row,col" -> value or formula
  function addSheet(name) {
    const s = chainable({
      name,
      hidden: false,
      charts: [],
      getName: () => name,
      getLastColumn: () => (name === "Matches" ? header.length : 0),
      getMaxColumns: () => 26,
      hideSheet() {
        s.hidden = true;
        return s;
      },
      newChart() {
        const opts = {};
        const b = chainable({
          setOption(k, v) {
            opts[k] = v;
            return b;
          },
          build: () => opts,
        });
        return b;
      },
      insertChart(c) {
        s.charts.push(c);
      },
      getRange(a, c, nr = 1, nc = 1) {
        const pos = typeof a === "string" ? parseA1(a) : { row: a, col: c };
        const put = (r, cc, v) => {
          cells[`${name}!${r},${cc}`] = v;
          if (name === "Matches" && r === 1) header[cc - 1] = v; // header grows
        };
        const rg = chainable({
          getSheet: () => s,
          getColumn: () => pos.col,
          getLastColumn: () => pos.col + nc - 1,
          getRow: () => pos.row,
          getLastRow: () => pos.row + nr - 1,
          getValues: () => (name === "Matches" && pos.row === 1 ? [header.slice()] : [[]]),
          setValues(vals) {
            vals.forEach((line, r) => line.forEach((v, cc) => put(pos.row + r, pos.col + cc, v)));
            return rg;
          },
          setValue(v) {
            put(pos.row, pos.col, v);
            return rg;
          },
          setFormula(v) {
            put(pos.row, pos.col, v);
            return rg;
          },
        });
        return rg;
      },
    });
    sheets.set(name, s);
    return s;
  }
  if (header.length) addSheet("Matches");
  const ss = chainable({
    getSheetByName: (n) => sheets.get(n) || null,
    insertSheet: (n) => addSheet(n),
    deleteSheet: (s) => sheets.delete(s.name),
  });
  const ctx = {
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ss,
      newDataValidation: () => chainable({}),
      getUi: () => {
        if (!ui) throw new Error("no ui");
        return { alert: () => "OK", ButtonSet: {}, Button: { OK: "OK" } };
      },
    },
    Charts: { ChartType: { COLUMN: "COLUMN", PIE: "PIE" } },
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(new URL("../apps-script/Code.gs", import.meta.url), "utf8"), ctx);
  const cell = (sheet, a1) => {
    const p = parseA1(a1);
    return cells[`${sheet}!${p.row},${p.col}`];
  };
  return { ctx, sheets, cells, cell };
}

const HEADER = exportPayload([]).columns;

test("setupStatistik builds the sheet with formulas on the right columns", () => {
  const env = statsEnv(HEADER);
  env.ctx.setupStatistik();
  assert.deepEqual([...env.sheets.keys()].sort(), ["Matches", "Statistik", "_Auswahl", "_Listen"]);
  assert.equal(env.sheets.get("_Auswahl").hidden, true);
  assert.equal(env.sheets.get("_Listen").hidden, true);
  assert.equal(env.sheets.get("Statistik").hidden, false);

  const L = (name) => colName(HEADER.indexOf(name) + 1);
  const sel = (name) => `'_Auswahl'!$${L(name)}$2:$${L(name)}`;
  // Everything in one column (B-G). Top table: rating + key figures.
  const nMatches = `COUNT(${sel("id")})`;
  const nWins = `COUNTIF(${sel("ergebnis")},"Sieg")`;
  const nLosses = `COUNTIF(${sel("ergebnis")},"Niederlage")`;
  const nAborted = `COUNTIF(${sel("status")},"abgebrochen")`;
  assert.deepEqual(
    ["B12", "C12", "D12", "E12", "F12", "G12"].map((c) => env.cell("Statistik", c)),
    ["Performance Rating (0–10)", "Ich", "Gegner", "Matches", "Siege : Niederl.", "Siegquote"]
  );
  const S = (name) => `SUM(${sel(name)})`;
  const q = (a, b) => `IFERROR(${a}/(${b}),0)`;
  const col = (r) => ["B", "C", "D", "E", "F", "G"].map((c) => env.cell("Statistik", c + r));
  // Rows are found by their label in column B (first match from row `from`),
  // so new rows do not break every row number in this test.
  const rowOf = (label, from = 12) => {
    for (let r = from; r < 300; r++) if (env.cell("Statistik", "B" + r) === label) return r;
    throw new Error("label not found: " + label);
  };
  const at = (c, label, from) => env.cell("Statistik", c + rowOf(label, from));
  // labels directly below each other, starting at `first`
  const block = (first, labels, from) => {
    const r0 = rowOf(first, from);
    assert.deepEqual(labels.map((_, i) => env.cell("Statistik", "B" + (r0 + i))), labels);
    return r0;
  };

  // ratings: Gesamt (= Bilanz row), Serve, Return, Vorhand, Rückhand (no volley rating)
  assert.equal(block("Gesamt", ["Gesamt", "Serve", "Return", "Vorhand", "Rückhand"]), 13);
  assert.notEqual(env.cell("Statistik", "B18"), "Volley / Smash");
  const bilanz = rowOf("Bilanz");
  const ratingRow = rowOf("Performance Rating (0–10)", bilanz);
  assert.equal(env.cell("Statistik", "C13"), `=C${ratingRow}`);
  assert.equal(env.cell("Statistik", "D13"), `=D${ratingRow}`);
  assert.equal(env.cell("Statistik", "E13"), `=${nMatches}&IF(${nAborted}>0,CHAR(10)&${nAborted}&" abgebrochen","")`);
  assert.equal(env.cell("Statistik", "F13"), `=${nWins}&" : "&${nLosses}`);
  assert.equal(env.cell("Statistik", "G13"), `=IFERROR(${nWins}/(${nWins}+${nLosses}),"–")`);
  assert.ok(env.cell("Statistik", "C10").startsWith(`=IFERROR(IF(${nMatches}=0,`));
  // Serve: ATP serve rating / 40
  {
    const s1 = S("aufschlag1_pkt_ich"), s1w = S("aufschlag1_gew_ich"), s2 = S("aufschlag2_pkt_ich");
    const s2w = S("aufschlag2_gew_ich"), g = S("aufschlagspiele_ich"), gw = S("aufschlagspiele_gew_ich");
    assert.equal(
      at("C", "Serve"),
      `=IF(OR(${s1}+${s2}<5,${g}=0),"–",MAX(0,MIN(10,(${q(s1, s1 + "+" + s2)}+${q(s1w, s1)}+${q(s2w, s2)}+${q(gw, g)})*100/40` +
        `+(${S("asse_ich")}-${S("doppelfehler_ich")})/${nMatches}/40)))`
    );
    assert.ok(at("D", "Serve").includes(S("aufschlag1_pkt_geg")));
  }
  // Return: ATP return rating / 40
  {
    const r1 = S("return1_pkt_ich"), r2 = S("return2_pkt_ich"), g = S("returnspiele_ich");
    assert.equal(
      at("C", "Return"),
      `=IF(OR(${r1}+${r2}<5,${g}=0),"–",MAX(0,MIN(10,(${q(S("return1_gew_ich"), r1)}+${q(S("return2_gew_ich"), r2)}` +
        `+${q(S("returnspiele_gew_ich"), g)}+${q(S("breakbaelle_verwertet_ich"), S("breakbaelle_chancen_ich"))})*100/40)))`
    );
  }
  // Vorhand/Rückhand: 10 * W / (W + UE) with that stroke
  for (const [label, h] of [["Vorhand", "vh"], ["Rückhand", "rh"]]) {
    const w = S(`winner_${h}_ich`), u = S(`unforced_${h}_ich`);
    assert.equal(at("C", label), `=IF(${w}+${u}<5,"–",10*${w}/(${w}+${u}))`);
    assert.ok(at("D", label).includes(S(`winner_${h}_geg`)));
  }
  assert.match(env.cell("Statistik", "B18"), /^Gesamt: .*Serve = .*Return = .*Vorhand\/Rückhand: 10/);

  block("Punkte", ["Punkte", "Gewonnene Punkte (Anteil)", "Gewonnene Sätze"]);
  assert.match(at("C", "Gewonnene Punkte (Anteil)"), /^=SUM\(.*&" \("&TEXT\(IFERROR\(.*,"0%"\)&"\)"$/);
  assert.equal(at("F", "Gewonnene Punkte (Anteil)"), `=IF(${nMatches}>1,(SUM(${sel("punkte_ich")}))/${nMatches},"")`);

  // Aufschlag: "won/total (pct)" rows, then aces, service winners, DF
  block("Aufschlag", ["Aufschlag", "Aufschlagpunkte gewonnen", "1. Aufschlag im Feld", "Punkte nach 1. Aufschlag",
    "Punkte nach 2. Aufschlag", "Aufschlagspiele gewonnen", "Breakbälle abgewehrt", "Asse", "Service-Winner", "Doppelfehler"]);
  {
    const s1 = S("aufschlag1_pkt_ich"), tot = s1 + "+" + S("aufschlag2_pkt_ich");
    assert.equal(at("C", "1. Aufschlag im Feld"), `=IF((${tot})=0,"–",${s1}&"/"&(${tot})&" ("&TEXT(${s1}/(${tot}),"0%")&")")`);
  }
  assert.ok(at("D", "Breakbälle abgewehrt").includes(S("breakbaelle_gegen_geg")));
  assert.equal(at("C", "Asse"), `=${S("asse_ich")}`);
  assert.equal(at("C", "Doppelfehler"), `=${S("doppelfehler_ich")}`);
  // Return
  block("Returnpunkte gewonnen", ["Returnpunkte gewonnen", "Punkte gegen 1. Aufschlag", "Punkte gegen 2. Aufschlag",
    "Returnspiele gewonnen", "Breakbälle verwertet"], 20);
  assert.equal(env.cell("Statistik", "B" + (rowOf("Returnpunkte gewonnen") - 1)), "Return");
  assert.ok(at("C", "Breakbälle verwertet").includes(S("breakbaelle_chancen_ich")));
  // Gewinnschläge & Fehler: total, forehand, backhand, volley
  const gf = block("Gewinnschläge & Fehler", ["Gewinnschläge & Fehler",
    "Winner", "   Vorhand", "   Rückhand", "   Volley / Smash",
    "Unforced Errors", "   Vorhand", "   Rückhand", "   Volley / Smash",
    "Forced Errors", "   Vorhand", "   Rückhand", "   Volley / Smash",
    "Ohne Kategorie (gewonnene Punkte)"]);
  assert.equal(env.cell("Statistik", "C" + (gf + 2)), `=${S("winner_vh_ich")}`);
  assert.equal(env.cell("Statistik", "C" + (gf + 4)), `=${S("winner_vo_ich")}`);
  assert.equal(env.cell("Statistik", "D" + (gf + 7)), `=${S("unforced_rh_geg")}`);
  assert.equal(env.cell("Statistik", "D" + (gf + 8)), `=${S("unforced_vo_geg")}`);
  assert.equal(env.cell("Statistik", "C" + (gf + 12)), `=${S("forced_vo_ich")}`);
  assert.equal(at("C", "Unforced Errors"), `=${S("unforced_ich")}`);

  // Bilanz rating: own aces/SW/winners + forced errors of the other side
  // against own double faults + unforced errors. No bars.
  const r = (c, label) => c + rowOf(label);
  const plusMe = `(${r("C", "Asse")}+${r("C", "Service-Winner")}+${r("C", "Winner")}+${r("D", "Forced Errors")})`;
  const minusMe = `(${r("C", "Doppelfehler")}+${r("C", "Unforced Errors")})`;
  assert.equal(env.cell("Statistik", "C" + ratingRow), `=IF(${plusMe}+${minusMe}<5,"–",10*${plusMe}/(${plusMe}+${minusMe}))`);
  const plusOpp = `(${r("D", "Asse")}+${r("D", "Service-Winner")}+${r("D", "Winner")}+${r("C", "Forced Errors")})`;
  const minusOpp = `(${r("D", "Doppelfehler")}+${r("D", "Unforced Errors")})`;
  assert.equal(env.cell("Statistik", "D" + ratingRow), `=IF(${plusOpp}+${minusOpp}<5,"–",10*${plusOpp}/(${plusOpp}+${minusOpp}))`);
  assert.deepEqual(col(ratingRow).slice(3), ["", "", ""]);
  assert.ok(!Object.values(env.cells).some((v) => typeof v === "string" && v.includes('"column"')));

  // share tables below Bilanz, second one after the room for the first pie
  const won = rowOf("Woher kommen meine Punkte?");
  assert.ok(won > ratingRow);
  assert.equal(env.cell("Statistik", "C" + (won + 1)), "=" + r("C", "Asse"));
  assert.equal(env.cell("Statistik", "D" + (won + 1)), `=IFERROR(C${won + 1}/C$${won + 8},0)`);
  assert.equal(env.cell("Statistik", "C" + (won + 8)), `=SUM(C${won + 1}:C${won + 7})`);
  const lost = rowOf("Wodurch verliere ich Punkte?");
  assert.equal(lost, won + 11 + 18); // table, then PIE_ROWS for the chart
  assert.equal(env.cell("Statistik", "C" + (lost + 5)), "=" + r("C", "Unforced Errors")); // own unforced errors
  assert.equal(env.cell("Statistik", "C" + (lost + 9)), `=SUM(C${lost + 1}:C${lost + 3})`);
  // nothing right of column G any more
  for (const key of Object.keys(env.cells)) {
    const [sheet, pos] = key.split("!");
    if (sheet === "Statistik") assert.ok(+pos.split(",")[1] <= 7, `cell right of G: ${key}`);
  }
  assert.equal(env.cell("Statistik", "C8"), "Alle (Summe)");
  assert.ok(env.cell("_Auswahl", "A2").includes(`FILTER('Matches'!$A$2:$${colName(HEADER.length)},`));
  assert.match(env.cell("_Listen", "B3"), /SORT\(FILTER\(TEXT\(/);
  assert.equal(env.sheets.get("Statistik").charts.length, 2);

  // Every formula: no unresolved column, balanced quotes and parentheses.
  for (const [key, v] of Object.entries(env.cells)) {
    if (typeof v !== "string" || v[0] !== "=") continue;
    assert.ok(!/undefined|\$\$|!\$2/.test(v), `${key}: ${v}`);
    assert.equal((v.match(/"/g) || []).length % 2, 0, `quotes in ${key}`);
    let depth = 0;
    for (const ch of v.replace(/"[^"]*"/g, "")) {
      if (ch === "(" || ch === "{") depth++;
      if (ch === ")" || ch === "}") depth--;
      assert.ok(depth >= 0, `parens in ${key}: ${v}`);
    }
    assert.equal(depth, 0, `parens in ${key}: ${v}`);
  }
});

test("setupStatistik adds the columns of app 0.6.0 to an older Matches sheet", () => {
  const old = HEADER.slice(0, HEADER.indexOf("ohne_kategorie_geg") + 1); // 34 columns
  const env = statsEnv(old.slice());
  env.ctx.setupStatistik();
  const header = Array.from({ length: HEADER.length }, (_, i) => env.cell("Matches", colName(i + 1) + "1"));
  assert.deepEqual(header.slice(34), HEADER.slice(34)); // same order as the app sends them
  // formulas then point to the new columns (forehand row below "Winner")
  let winnerRow = 12;
  while (env.cell("Statistik", "B" + winnerRow) !== "Winner") winnerRow++;
  assert.ok(env.cell("Statistik", "C" + (winnerRow + 1)).includes(`$${colName(HEADER.indexOf("winner_vh_ich") + 1)}$2:`));
  assert.ok(env.cell("Statistik", "C" + (winnerRow + 3)).includes(`$${colName(HEADER.indexOf("winner_vo_ich") + 1)}$2:`));
});

test("setupStatistik can be run again and rebuilds the sheets", () => {
  const env = statsEnv(HEADER, { ui: true });
  env.ctx.setupStatistik();
  env.ctx.setupStatistik();
  assert.equal(env.sheets.size, 4);
  assert.equal(env.sheets.get("Statistik").charts.length, 2);
});

test("setupStatistik without exported matches gives a clear error", () => {
  const env = statsEnv([]);
  assert.throws(() => env.ctx.setupStatistik(), /Zuerst Matches von der Uhr exportieren/);
  assert.equal(env.sheets.size, 0);
});

test("changing a filter resets the match selection", () => {
  const env = statsEnv(HEADER);
  env.ctx.setupStatistik();
  const stats = env.sheets.get("Statistik");
  stats.getRange("C8").setValue("2026-11-20 18:03 · Laura · 1:0");
  env.ctx.onEdit({ range: stats.getRange("C8") });
  assert.equal(env.cell("Statistik", "C8"), "2026-11-20 18:03 · Laura · 1:0");
  env.ctx.onEdit({ range: stats.getRange(4, 3, 1, 2) }); // merged Gegner cell C4:D4
  assert.equal(env.cell("Statistik", "C8"), "Alle (Summe)");
});
