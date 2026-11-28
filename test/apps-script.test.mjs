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
        const put = (r, cc, v) => (cells[`${name}!${r},${cc}`] = v);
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
  assert.equal(env.cell("Statistik", "C13"), "=C35"); // big numbers on top = Bilanz row
  assert.equal(env.cell("Statistik", "D13"), "=D35");
  assert.equal(env.cell("Statistik", "E13"), `=${nMatches}&IF(${nAborted}>0,CHAR(10)&${nAborted}&" abgebrochen","")`);
  assert.equal(env.cell("Statistik", "F13"), `=${nWins}&" : "&${nLosses}`);
  assert.equal(env.cell("Statistik", "G13"), `=IFERROR(${nWins}/(${nWins}+${nLosses}),"–")`);
  assert.ok(env.cell("Statistik", "C10").startsWith(`=IFERROR(IF(${nMatches}=0,`));

  assert.equal(env.cell("Statistik", "B15"), "Punkte");
  assert.equal(env.cell("Statistik", "B16"), "Gewonnene Punkte (Anteil)");
  assert.match(env.cell("Statistik", "C16"), /^=SUM\(.*&" \("&TEXT\(IFERROR\(.*,"0%"\)&"\)"$/);
  assert.equal(env.cell("Statistik", "F16"), `=IF(${nMatches}>1,(SUM(${sel("punkte_ich")}))/${nMatches},"")`);
  assert.equal(env.cell("Statistik", "B17"), "Gewonnene Sätze"); // no separate percentage row
  // serve/return: won points with percentage in the same cell
  assert.equal(env.cell("Statistik", "B18"), "Aufschlagpunkte gewonnen (Quote)");
  assert.equal(
    env.cell("Statistik", "C18"),
    `=SUM(${sel("aufschlag_gew_ich")})&" ("&TEXT(IFERROR(SUM(${sel("aufschlag_gew_ich")})/(SUM(${sel("aufschlag_pkt_ich")})),0),"0%")&")"`
  );
  assert.equal(env.cell("Statistik", "B19"), "Returnpunkte gewonnen (Quote)");
  assert.ok(env.cell("Statistik", "D19").includes(`SUM(${sel("return_pkt_geg")})`));
  assert.equal(env.cell("Statistik", "C22"), `=SUM(${sel("asse_ich")})`);
  assert.equal(env.cell("Statistik", "D26"), `=SUM(${sel("unforced_geg")})`);
  assert.equal(env.cell("Statistik", "C27"), `=SUM(${sel("forced_ich")})`);

  // Performance Rating: own aces/SW/winners + forced errors of the other
  // side against own double faults + unforced errors. No bars.
  assert.equal(env.cell("Statistik", "B35"), "Performance Rating (0–10)");
  const plusMe = "(C22+C23+C24+D27)", minusMe = "(C25+C26)";
  assert.equal(env.cell("Statistik", "C35"), `=IF(${plusMe}+${minusMe}<5,"–",10*${plusMe}/(${plusMe}+${minusMe}))`);
  const plusOpp = "(D22+D23+D24+C27)", minusOpp = "(D25+D26)";
  assert.equal(env.cell("Statistik", "D35"), `=IF(${plusOpp}+${minusOpp}<5,"–",10*${plusOpp}/(${plusOpp}+${minusOpp}))`);
  assert.equal(env.cell("Statistik", "E35"), "");
  assert.ok(!Object.values(env.cells).some((v) => typeof v === "string" && v.includes('"column"')));

  // share tables below Bilanz, second one after the room for the first pie
  assert.equal(env.cell("Statistik", "B38"), "Woher kommen meine Punkte?");
  assert.equal(env.cell("Statistik", "C39"), "=C22");
  assert.equal(env.cell("Statistik", "D39"), "=IFERROR(C39/C$46,0)");
  assert.equal(env.cell("Statistik", "C46"), "=SUM(C39:C45)");
  assert.equal(env.cell("Statistik", "B67"), "Wodurch verliere ich Punkte?");
  assert.equal(env.cell("Statistik", "C72"), "=C26"); // own unforced errors
  assert.equal(env.cell("Statistik", "C76"), "=SUM(C68:C70)");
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
