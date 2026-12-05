/**
 * Tennis Tracker -> Google Sheets
 *
 * Receives match rows from the Tennis Tracker watch app (via the side
 * service in the Zepp app) and the phone app, and writes them into the
 * sheet "Matches". The phone app also reads the rows back
 * ({action: "list"}) and deletes matches ({action: "delete", ids}).
 * One row per match, identified by the column "id": a match that is
 * already in the sheet is updated, never duplicated.
 *
 * Setup: see README of the project ("Export nach Google Sheets").
 *   1. In the Google Sheet: Erweiterungen -> Apps Script, paste this file.
 *   2. Change TOKEN below to a secret word of your choice.
 *   3. Bereitstellen -> Neue Bereitstellung -> Web-App,
 *      Ausführen als: Ich, Zugriff: Jeder -> URL (…/exec) kopieren.
 *   4. URL and token into the Zepp app settings of Tennis Tracker.
 */

var TOKEN = "HIER-GEHEIMES-WORT-EINTRAGEN";
var SHEET_NAME = "Matches";

function doPost(e) {
  try {
    var data = JSON.parse(e.postData.contents);
    if (TOKEN && data.token !== TOKEN) return json_({ ok: false, error: "TOKEN" });
    if (data.action === "list") return json_(listRows_(getSheet_()));
    if (data.action === "delete") {
      if (!Array.isArray(data.ids)) return json_({ ok: false, error: "BAD_REQUEST" });
      return withLock_(function () {
        return { ok: true, deleted: deleteRows_(getSheet_(), data.ids) };
      });
    }
    if (!data.columns || !data.rows) return json_({ ok: false, error: "BAD_REQUEST" });
    return withLock_(function () {
      var result = upsertRows_(getSheet_(), data.columns, data.rows);
      return { ok: true, added: result.added, updated: result.updated };
    });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  }
}

// Open the /exec URL in a browser to check the deployment.
function doGet() {
  return json_({ ok: true, info: "Tennis Tracker Export bereit" });
}

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    return json_(fn());
  } finally {
    lock.releaseLock();
  }
}

/**
 * Phone app: all matches as { columns: header, rows: data rows }.
 * Dates (e.g. "datum", which Sheets turns into a date) are sent as text.
 */
function listRows_(sheet) {
  var lastCol = sheet.getLastColumn();
  var lastRow = sheet.getLastRow();
  if (!lastCol || lastRow < 1) return { ok: true, columns: [], rows: [] };
  var values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
  var columns = values[0].map(String);
  var rows = values.slice(1).filter(function (r) {
    return r.some(function (v) {
      return v !== "";
    });
  });
  rows = rows.map(function (r) {
    return r.map(function (v) {
      return v instanceof Date ? v.toISOString() : v;
    });
  });
  return { ok: true, columns: columns, rows: rows };
}

/** Phone app: deletes the rows of the given match ids, returns the count. */
function deleteRows_(sheet, ids) {
  var lastCol = sheet.getLastColumn();
  var lastRow = sheet.getLastRow();
  if (!lastCol || lastRow < 2) return 0;
  var header = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var idCol = header.indexOf("id");
  if (idCol < 0) return 0;
  var wanted = {};
  ids.forEach(function (id) {
    wanted[String(id)] = true;
  });
  var col = sheet.getRange(2, idCol + 1, lastRow - 1, 1).getValues();
  var n = 0;
  // bottom up, so the row numbers above stay valid
  for (var i = col.length - 1; i >= 0; i--) {
    if (wanted[String(col[i][0])]) {
      sheet.deleteRow(i + 2);
      n++;
    }
  }
  return n;
}

function getSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  return ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
}

/**
 * Writes rows (arrays in the order of `columns`) into the sheet.
 * Header row is created on first use; unknown columns are appended at the
 * end, so newer app versions with more columns keep working.
 */
function upsertRows_(sheet, columns, rows) {
  var lastCol = sheet.getLastColumn();
  var header = lastCol ? sheet.getRange(1, 1, 1, lastCol).getValues()[0] : [];
  header = header.filter(function (h) {
    return h !== "";
  });
  if (!header.length) {
    header = columns.slice();
    sheet.getRange(1, 1, 1, header.length).setValues([header]);
    sheet.setFrozenRows(1);
  }
  columns.forEach(function (c) {
    if (header.indexOf(c) < 0) {
      header.push(c);
      sheet.getRange(1, header.length).setValue(c);
    }
  });

  var idCol = header.indexOf("id");
  // Long ids would otherwise be shown as 1.79517E+12.
  if (sheet.getMaxRows() > 1) {
    sheet.getRange(2, idCol + 1, sheet.getMaxRows() - 1, 1).setNumberFormat("0");
  }

  var rowById = {};
  var lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    var ids = sheet.getRange(2, idCol + 1, lastRow - 1, 1).getValues();
    for (var i = 0; i < ids.length; i++) rowById[String(ids[i][0])] = i + 2;
  }

  var appended = [];
  var appendedById = {};
  var updated = 0;
  rows.forEach(function (r) {
    var obj = {};
    columns.forEach(function (c, i) {
      obj[c] = r[i];
    });
    var values = header.map(function (h) {
      return obj.hasOwnProperty(h) ? obj[h] : "";
    });
    var key = String(obj.id);
    if (rowById[key]) {
      sheet.getRange(rowById[key], 1, 1, header.length).setValues([values]);
      updated++;
    } else if (appendedById.hasOwnProperty(key)) {
      appended[appendedById[key]] = values; // same match twice in one request
    } else {
      appendedById[key] = appended.length;
      appended.push(values);
    }
  });
  if (appended.length) {
    sheet.getRange(sheet.getLastRow() + 1, 1, appended.length, header.length).setValues(appended);
  }
  return { added: appended.length, updated: updated };
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}

// ======================================================================
// Statistik-Blatt
//
// Menü "🎾 Tennis -> Statistik-Blatt erstellen / neu aufbauen" legt das
// Blatt "Statistik" an: Filter (Gegner, Zeitraum, Status, Match) und eine
// Übersicht Ich vs. Gegner (Winner, UE, FE, Asse, ...). Ohne Match-Auswahl
// werden alle Matches im Filter zusammengezählt. Alles sind Formeln, neue
// Exporte erscheinen also sofort. Zwei versteckte Hilfsblätter:
//   _Listen  - Auswahllisten (Gegner, Matches im Filter)
//   _Auswahl - die ausgewählten Zeilen aus "Matches" (gleiche Spalten)
// Die Web-App (doPost) nutzt nichts davon: nach einer Änderung hier ist
// keine neue Bereitstellung nötig.
// ======================================================================

var STATS_SHEET = "Statistik";
var SEL_SHEET = "_Auswahl";
var LIST_SHEET = "_Listen";
var ALL_OPP = "Alle";
var ALL_MATCHES = "Alle (Summe)";
var STATUS_OPTIONS = ["Alle", "Nur vollständige", "Nur abgebrochene"];
var COLOR_ME = "#2e7d32";
var COLOR_OPP = "#ef6c00";
var COLOR_ERR = "#c62828";
var COLOR_NONE = "#9e9e9e";
// Performance Rating needs at least this many winners + errors, else "–".
var RATING_MIN_ACTIONS = 5;
// Empty rows left below a table for its pie chart.
var PIE_ROWS = 18;

// Filter cells on the Statistik sheet (column C, rows 4-8).
var FILTER_CELLS = { opp: "C4", from: "C5", to: "C6", status: "C7", match: "C8" };

var STATS_COLUMNS = ["id", "datum", "gegner", "format", "einstand", "status", "ergebnis", "stand"];
["saetze", "punkte", "aufschlag_pkt", "aufschlag_gew", "return_pkt", "return_gew", "asse",
  "doppelfehler", "servicewinner", "winner", "unforced", "forced", "ohne_kategorie"].forEach(function (n) {
  STATS_COLUMNS.push(n + "_ich", n + "_geg");
});
// Columns since app version 0.6.0 (1st/2nd serve, games, break points,
// forehand/backhand/volley). Added empty to "Matches" if no such export
// came yet; same order as the app sends them.
var STATS_COLUMNS_V6 = [];
["aufschlag1_pkt", "aufschlag1_gew", "aufschlag2_pkt", "aufschlag2_gew", "return1_pkt", "return1_gew",
  "return2_pkt", "return2_gew", "aufschlagspiele", "aufschlagspiele_gew", "returnspiele", "returnspiele_gew",
  "breakbaelle_gegen", "breakbaelle_abgewehrt", "breakbaelle_chancen", "breakbaelle_verwertet",
  "winner_vh", "winner_rh", "unforced_vh", "unforced_rh", "forced_vh", "forced_rh",
  "winner_vo", "unforced_vo", "forced_vo"].forEach(function (n) {
  STATS_COLUMNS_V6.push(n + "_ich", n + "_geg");
});

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu("🎾 Tennis")
    .addItem("Statistik-Blatt erstellen / neu aufbauen", "setupStatistik")
    .addItem("Statistik-Filter zurücksetzen", "resetStatistikFilter")
    .addToUi();
}

// Changing Gegner/Von/Bis/Status resets the match selection, so the list
// of matches and the selected match always fit together.
function onEdit(e) {
  var r = e && e.range;
  if (!r || r.getSheet().getName() !== STATS_SHEET) return;
  if (r.getColumn() <= 3 && r.getLastColumn() >= 3 && r.getRow() <= 7 && r.getLastRow() >= 4) {
    r.getSheet().getRange(FILTER_CELLS.match).setValue(ALL_MATCHES);
  }
}

function resetStatistikFilter() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(STATS_SHEET);
  if (!sheet) return;
  sheet.getRange(FILTER_CELLS.opp).setValue(ALL_OPP);
  sheet.getRange(FILTER_CELLS.from).clearContent();
  sheet.getRange(FILTER_CELLS.to).clearContent();
  sheet.getRange(FILTER_CELLS.status).setValue(STATUS_OPTIONS[0]);
  sheet.getRange(FILTER_CELLS.match).setValue(ALL_MATCHES);
}

function setupStatistik() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var matches = ss.getSheetByName(SHEET_NAME);
  var lastCol = matches ? matches.getLastColumn() : 0;
  var header = lastCol ? matches.getRange(1, 1, 1, lastCol).getValues()[0] : [];
  var missing = STATS_COLUMNS.filter(function (c) {
    return header.indexOf(c) < 0;
  });
  if (missing.length) {
    throw new Error(
      'Im Blatt "' + SHEET_NAME + '" fehlen Spalten (' + missing.join(", ") +
        "). Zuerst Matches von der Uhr exportieren."
    );
  }
  var names = [STATS_SHEET, SEL_SHEET, LIST_SHEET];
  var exists = names.some(function (n) {
    return ss.getSheetByName(n);
  });
  if (exists && !confirm_('Das Blatt "' + STATS_SHEET + '" wird neu aufgebaut. Eigene Änderungen darauf gehen verloren. Fortfahren?')) {
    return;
  }
  var newCols = STATS_COLUMNS_V6.filter(function (c) {
    return header.indexOf(c) < 0;
  });
  if (newCols.length) {
    matches.getRange(1, header.length + 1, 1, newCols.length).setValues([newCols]);
    header = header.concat(newCols);
  }
  names.forEach(function (n) {
    var s = ss.getSheetByName(n);
    if (s) ss.deleteSheet(s);
  });
  // Create all three first, so formulas referring to each other resolve.
  var stats = ss.insertSheet(STATS_SHEET, 0);
  var sel = ss.insertSheet(SEL_SHEET);
  var lists = ss.insertSheet(LIST_SHEET);

  var f = statsFormulas_(header);
  buildSelection_(sel, f);
  buildLists_(lists, f);
  buildStats_(stats, lists, f);

  sel.hideSheet();
  lists.hideSheet();
  ss.setActiveSheet(stats);
  try {
    ss.toast("Statistik-Blatt erstellt.", "🎾 Tennis");
  } catch (e) {}
}

function confirm_(msg) {
  try {
    var ui = SpreadsheetApp.getUi();
    return ui.alert(msg, ui.ButtonSet.OK_CANCEL) === ui.Button.OK;
  } catch (e) {
    return true; // run from the script editor: no dialog available
  }
}

function colLetter_(n) {
  var s = "";
  while (n > 0) {
    var m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = (n - m - 1) / 26;
  }
  return s;
}

/**
 * Formula building blocks for a given header of "Matches".
 * Apps Script expects English function names and "," as separator;
 * Sheets shows the formulas in the spreadsheet's locale.
 */
function statsFormulas_(header) {
  var col = {};
  header.forEach(function (h, i) {
    if (h !== "" && !col[h]) col[h] = colLetter_(i + 1);
  });
  var lastLetter = colLetter_(header.length);
  function quote(sheet) {
    return "'" + sheet + "'!";
  }
  // whole column (from row 2) in Matches / in the selection copy
  function m(name) {
    return quote(SHEET_NAME) + "$" + col[name] + "$2:$" + col[name];
  }
  function a(name) {
    return quote(SEL_SHEET) + "$" + col[name] + "$2:$" + col[name];
  }
  var S = quote(STATS_SHEET);
  var OPP = S + "$C$4", FROM = S + "$C$5", TO = S + "$C$6", STATUS = S + "$C$7", MATCH = S + "$C$8";

  // "stand" like "5:4" may have been turned into a time by Sheets.
  function stand(ref) {
    return "IF(ISNUMBER(" + ref + '),TEXT(' + ref + ',"h:m"),' + ref + ")";
  }
  var date = "IFERROR(VALUE(" + m("datum") + "),0)";
  var label =
    "TEXT(" + date + ',"yyyy-mm-dd hh:mm")&" · "&IF(' + m("gegner") + '="","ohne Name",' + m("gegner") +
    ')&" · "&' + stand(m("stand"));
  var nonEmpty = m("id") + '<>""';
  var filterMask =
    "((" + OPP + '="")+(' + OPP + '="' + ALL_OPP + '")+(' + m("gegner") + "=" + OPP + "))" +
    "*((" + FROM + '="")+(' + date + ">=" + FROM + "))" +
    "*((" + TO + '="")+(' + date + "<" + TO + "+1))" +
    "*((" + STATUS + '="")+(' + STATUS + '="' + STATUS_OPTIONS[0] + '")+(' + m("status") + "=IF(" + STATUS +
    '="' + STATUS_OPTIONS[2] + '","abgebrochen","vollstaendig")))';
  var allSel = "OR(" + MATCH + '="",' + MATCH + '="' + ALL_MATCHES + '")';
  // A selected match ignores the filters (its list is filtered already).
  var selMask = "(" + allSel + ")*" + filterMask + "+(NOT(" + allSel + "))*(" + label + "=" + MATCH + ")";

  return {
    a: a,
    stand: stand,
    sum: function (name) {
      return "SUM(" + a(name) + ")";
    },
    selHeader: "=ARRAYFORMULA(" + quote(SHEET_NAME) + "A1:" + lastLetter + "1)",
    selRows:
      "=ARRAYFORMULA(IFERROR(FILTER(" + quote(SHEET_NAME) + "$A$2:$" + lastLetter + "," + nonEmpty + "," +
      selMask + '),""))',
    oppList: "=IFERROR(SORT(UNIQUE(FILTER(" + m("gegner") + "," + m("gegner") + '<>""))),"")',
    // newest first: labels start with yyyy-mm-dd hh:mm
    matchList: "=ARRAYFORMULA(IFERROR(SORT(FILTER(" + label + "," + nonEmpty + "," + filterMask + '),1,FALSE),""))',
  };
}

function buildSelection_(sheet, f) {
  sheet.getRange("A1").setFormula(f.selHeader);
  sheet.getRange("A2").setFormula(f.selRows);
}

function buildLists_(sheet, f) {
  sheet.getRange("A1:C2").setValues([
    ["Gegner", "Matches", "Status"],
    [ALL_OPP, ALL_MATCHES, STATUS_OPTIONS[0]],
  ]);
  sheet.getRange("A3").setFormula(f.oppList);
  sheet.getRange("B3").setFormula(f.matchList);
  sheet.getRange("C3:C4").setValues([[STATUS_OPTIONS[1]], [STATUS_OPTIONS[2]]]);
}

function buildStats_(sheet, lists, f) {
  var sum = f.sum, a = f.a;
  var formats = []; // [a1, numberFormat]

  // ---- column widths, title ----
  // Everything lives in columns B-G (one column of tables, fits a phone);
  // the columns to the right are hidden.
  [16, 220, 95, 95, 130, 95, 90].forEach(function (w, i) {
    sheet.setColumnWidth(i + 1, w);
  });
  if (sheet.getMaxColumns() > 7) sheet.hideColumns(8, sheet.getMaxColumns() - 7);
  sheet.setHiddenGridlines(true);
  sheet.getRange("B1").setValue("🎾 Tennis Statistik").setFontSize(18).setFontWeight("bold").setFontColor("#1b5e20");
  sheet
    .getRange("B2")
    .setValue("Filter wählen und ein Match auswählen – bei „" + ALL_MATCHES + "“ werden alle Matches im Filter zusammengezählt.")
    .setFontColor("#757575")
    .setFontStyle("italic");

  // ---- filters ----
  sheet.getRange("B4:B8").setValues([["Gegner"], ["Von (Datum)"], ["Bis (Datum)"], ["Status"], ["Match"]]).setFontWeight("bold");
  ["C4:D4", "C7:D7", "C8:G8", "C10:G10"].forEach(function (r) {
    sheet.getRange(r).merge();
  });
  sheet.getRange(FILTER_CELLS.opp).setValue(ALL_OPP);
  sheet.getRange(FILTER_CELLS.status).setValue(STATUS_OPTIONS[0]);
  sheet.getRange(FILTER_CELLS.match).setValue(ALL_MATCHES);
  sheet.getRange("D5").setValue("leer = ohne Grenze").setFontColor(COLOR_NONE).setFontStyle("italic");
  ["C4:D4", "C5", "C6", "C7:D7", "C8:G8"].forEach(function (r) {
    sheet.getRange(r).setBackground("#fffde7").setBorder(true, true, true, true, null, null, "#bdbdbd", null);
  });
  var dv = function () {
    return SpreadsheetApp.newDataValidation();
  };
  sheet.getRange(FILTER_CELLS.opp).setDataValidation(dv().requireValueInRange(lists.getRange("A2:A"), true).setAllowInvalid(false).build());
  sheet.getRange(FILTER_CELLS.status).setDataValidation(dv().requireValueInList(STATUS_OPTIONS, true).setAllowInvalid(false).build());
  sheet.getRange(FILTER_CELLS.match).setDataValidation(dv().requireValueInRange(lists.getRange("B2:B"), true).setAllowInvalid(false).build());
  sheet.getRange("C5:C6").setDataValidation(dv().requireDate().setAllowInvalid(false).build()).setNumberFormat("dd.mm.yyyy");

  // ---- main column from B12: tables one below the other ----
  // Rows are numbered while they are added (R[key] = row of that line) and
  // built afterwards, so a row may refer to rows further down.
  var specs = [];
  var R = {};
  var add = function (key, build) {
    var r = 12 + specs.length;
    if (key) R[key] = r;
    specs.push([r, build]);
  };
  var C = function (key) {
    return "C" + R[key];
  };
  var D = function (key) {
    return "D" + R[key];
  };
  var spark = function (c, d) {
    return "=IF(N(" + c + ")+N(" + d + ')=0,"",SPARKLINE({' + c + "," + d + '},{"charttype","bar";"color1","' +
      COLOR_ME + '";"color2","' + COLOR_OPP + '"}))';
  };
  var bar = function (ref, color) {
    return "=IF(N(" + ref + ')=0,"",SPARKLINE(' + ref + ',{"charttype","bar";"max",1;"color1","' + color + '"}))';
  };
  // counts of the selection (as expressions, used in several cells)
  var nMatches = "COUNT(" + a("id") + ")";
  var nWins = "COUNTIF(" + a("ergebnis") + ',"Sieg")';
  var nLosses = "COUNTIF(" + a("ergebnis") + ',"Niederlage")';
  var nAborted = "COUNTIF(" + a("status") + ',"abgebrochen")';
  var avg = function (x) {
    return "=IF(" + nMatches + ">1,(" + x + ")/" + nMatches + ',"")';
  };
  var head = function (t) {
    return function () {
      return [t, "Ich", "Gegner", "Ich ↔ Gegner", "Ø Ich", "Ø Gegner"];
    };
  };
  var blank = function () {
    return ["", "", "", "", "", ""];
  };
  // c, d: expressions (without "=") for Ich and Gegner
  var calc = function (label, c, d) {
    return function (r) {
      formats.push(["C" + r + ":D" + r, "0"], ["F" + r + ":G" + r, "0.0"]);
      return [label, "=" + c, "=" + d, spark("C" + r, "D" + r), avg("C" + r), avg("D" + r)];
    };
  };
  var cnt = function (label, base) {
    return calc(label, sum(base + "_ich"), sum(base + "_geg"));
  };
  // "33 (60%)": count with its percentage of `total` (text)
  var withPct = function (x, total) {
    return "=" + x + '&" ("&TEXT(IFERROR(' + x + "/(" + total + '),0),"0%")&")"';
  };
  // Like withPct for Ich and Gegner; bar only where both counts compare.
  var pctRow = function (label, me, opp, totalMe, totalOpp, withBar) {
    return function (r) {
      formats.push(["F" + r + ":G" + r, "0.0"]);
      return [label, withPct(me, totalMe), withPct(opp, totalOpp), withBar ? spark(me, opp) : "", avg(me), avg(opp)];
    };
  };
  // Performance Rating 0-10: normalized Aggressive Margin.
  // Plus = Ass + Service-Winner + Winner + vom Gegner erzwungene Fehler,
  // Minus = Doppelfehler + Unforced Errors. 10*Plus/(Plus+Minus).
  var rating = function (own, other) {
    var plus = "(" + own("asse") + "+" + own("sw") + "+" + own("winner") + "+" + other("fe") + ")";
    var minus = "(" + own("df") + "+" + own("ue") + ")";
    return "=IF(" + plus + "+" + minus + "<" + RATING_MIN_ACTIONS + ',"–",10*' + plus + "/(" + plus + "+" + minus + "))";
  };
  // Table "label | Anzahl | Anteil | bar" with a sum row and group rows.
  // items: [label, ref, color]; groups: [label, firstItem, lastItem, color]
  var shareTable = function (key, title, items, sumLabel, groups) {
    var top = 12 + specs.length;
    var sumRow = top + items.length + 1;
    add(key, function () {
      return [title, "Anzahl", "Anteil", "", "", ""];
    });
    items.forEach(function (it) {
      add("", function (r) {
        formats.push(["C" + r, "0"], ["D" + r, "0%"]);
        return [it[0], "=" + it[1], "=IFERROR(C" + r + "/C$" + sumRow + ",0)", bar("D" + r, it[2]), "", ""];
      });
    });
    add("", function (r) {
      formats.push(["C" + r, "0"]);
      return [sumLabel, "=SUM(C" + (top + 1) + ":C" + (sumRow - 1) + ")", "", "", "", ""];
    });
    groups.forEach(function (g) {
      add("", function (r) {
        formats.push(["C" + r, "0"], ["D" + r, "0%"]);
        return [g[0], "=SUM(C" + (top + 1 + g[1]) + ":C" + (top + 1 + g[2]) + ")",
          "=IFERROR(C" + r + "/C$" + sumRow + ",0)", bar("D" + r, g[3]), "", ""];
      });
    });
    return { top: top, items: items.length, sumRow: sumRow, last: 11 + specs.length };
  };
  var spaceForChart = function () {
    var first = 12 + specs.length;
    for (var i = 0; i < PIE_ROWS; i++) add("", blank);
    return first;
  };

  // "18/30 (60%)", "–" without data; won/total are expressions
  var fracText = function (won, total) {
    return "=IF((" + total + ')=0,"–",' + won + '&"/"&(' + total + ')&" ("&TEXT(' + won + "/(" + total + '),"0%")&")")';
  };
  var fracRow = function (label, wonMe, totalMe, wonOpp, totalOpp) {
    return function () {
      return [label, fracText(wonMe, totalMe), fracText(wonOpp, totalOpp), "", "", ""];
    };
  };
  // same with column names, e.g. ("aufschlag1_gew", "aufschlag1_pkt")
  var frac = function (label, won, total) {
    return fracRow(label, sum(won + "_ich"), sum(total + "_ich"), sum(won + "_geg"), sum(total + "_geg"));
  };
  var subRows = []; // forehand/backhand rows below a total
  var sub = function (key, label, base) {
    var build = cnt("   " + label, base);
    return add(key, function (r) {
      subRows.push(r);
      return build(r);
    });
  };

  // ATP-style ratings, divided by 40 to fit the 0-10 scale (x: "_ich"/"_geg")
  var q = function (a, b) {
    return "IFERROR(" + a + "/(" + b + "),0)";
  };
  var clamp10 = function (x) {
    return "MAX(0,MIN(10," + x + "))";
  };
  // Serve = % 1st serve in + % won after 1st + % won after 2nd + % service
  // games won + aces/match - double faults/match
  var serveRating = function (x) {
    var s1 = sum("aufschlag1_pkt" + x), s1w = sum("aufschlag1_gew" + x);
    var s2 = sum("aufschlag2_pkt" + x), s2w = sum("aufschlag2_gew" + x);
    var g = sum("aufschlagspiele" + x), gw = sum("aufschlagspiele_gew" + x);
    return "=IF(OR(" + s1 + "+" + s2 + "<" + RATING_MIN_ACTIONS + "," + g + '=0),"–",' +
      clamp10("(" + q(s1, s1 + "+" + s2) + "+" + q(s1w, s1) + "+" + q(s2w, s2) + "+" + q(gw, g) + ")*100/40" +
        "+(" + sum("asse" + x) + "-" + sum("doppelfehler" + x) + ")/" + nMatches + "/40") + ")";
  };
  // Return = % won against 1st + against 2nd serve + % return games won
  // + % break points converted
  var returnRating = function (x) {
    var r1 = sum("return1_pkt" + x), r1w = sum("return1_gew" + x);
    var r2 = sum("return2_pkt" + x), r2w = sum("return2_gew" + x);
    var g = sum("returnspiele" + x), gw = sum("returnspiele_gew" + x);
    var bc = sum("breakbaelle_chancen" + x), bw = sum("breakbaelle_verwertet" + x);
    return "=IF(OR(" + r1 + "+" + r2 + "<" + RATING_MIN_ACTIONS + "," + g + '=0),"–",' +
      clamp10("(" + q(r1w, r1) + "+" + q(r2w, r2) + "+" + q(gw, g) + "+" + q(bw, bc) + ")*100/40") + ")";
  };
  // Forehand/backhand = 10 * winners / (winners + unforced errors)
  var strokeRating = function (x, h) {
    var wn = sum("winner_" + h + x), ue = sum("unforced_" + h + x);
    return "=IF(" + wn + "+" + ue + "<" + RATING_MIN_ACTIONS + ',"–",10*' + wn + "/(" + wn + "+" + ue + "))";
  };
  var ratingRow = function (label, me, opp) {
    return function (r) {
      formats.push(["C" + r + ":D" + r, "0.0"]);
      return [label, me, opp, "", "", ""];
    };
  };

  // All Performance Ratings first (Gesamt refers to the Bilanz row further
  // down), key figures of the selection to their right in the same table
  add("ratingHead", function () {
    return ["Performance Rating (0–10)", "Ich", "Gegner", "Matches", "Siege : Niederl.", "Siegquote"];
  });
  add("ratingTop", function (r) {
    formats.push(["C" + r + ":D" + r, "0.0"], ["G" + r, "0%"]);
    return [
      "Gesamt",
      "=" + C("rating"),
      "=" + D("rating"),
      "=" + nMatches + "&IF(" + nAborted + ">0,CHAR(10)&" + nAborted + '&" abgebrochen","")',
      "=" + nWins + '&" : "&' + nLosses,
      "=IFERROR(" + nWins + "/(" + nWins + "+" + nLosses + '),"–")',
    ];
  });
  add("rServe", ratingRow("Serve", serveRating("_ich"), serveRating("_geg")));
  add("rReturn", ratingRow("Return", returnRating("_ich"), returnRating("_geg")));
  add("rVh", ratingRow("Vorhand", strokeRating("_ich", "vh"), strokeRating("_geg", "vh")));
  add("rRh", ratingRow("Rückhand", strokeRating("_ich", "rh"), strokeRating("_geg", "rh")));
  add("ratingsNote", function () {
    return [
      "Gesamt: Gewinnschläge vs. eigene Fehler (siehe Bilanz). Serve und Return: ATP-Rating ÷ 40 – " +
        "Serve = % 1. Aufschlag im Feld + % Punkte nach 1. + % nach 2. Aufschlag + % Aufschlagspiele gewonnen " +
        "+ Ø Asse − Ø Doppelfehler pro Match; Return = % Punkte gegen 1. + % gegen 2. Aufschlag " +
        "+ % Returnspiele gewonnen + % Breakbälle verwertet. Vorhand/Rückhand: 10 × Winner / (Winner + " +
        "Unforced Errors) mit diesem Schlag. „–“ bei zu wenig Daten (weniger als " + RATING_MIN_ACTIONS +
        " Punkte mit Angabe 1./2. Aufschlag bzw. Winner + UE).",
      "", "", "", "", "",
    ];
  });
  add("", blank);

  var ptsMe = sum("punkte_ich");
  var ptsOpp = sum("punkte_geg");
  add("head1", head("Punkte"));
  add("punkte", pctRow("Gewonnene Punkte (Anteil)", ptsMe, ptsOpp, ptsMe + "+" + ptsOpp, ptsMe + "+" + ptsOpp, true));
  add("saetze", cnt("Gewonnene Sätze", "saetze"));
  add("", blank);

  add("headServe", head("Aufschlag"));
  add("svPts", frac("Aufschlagpunkte gewonnen", "aufschlag_gew", "aufschlag_pkt"));
  add("", fracRow("1. Aufschlag im Feld",
    sum("aufschlag1_pkt_ich"), sum("aufschlag1_pkt_ich") + "+" + sum("aufschlag2_pkt_ich"),
    sum("aufschlag1_pkt_geg"), sum("aufschlag1_pkt_geg") + "+" + sum("aufschlag2_pkt_geg")));
  add("", frac("Punkte nach 1. Aufschlag", "aufschlag1_gew", "aufschlag1_pkt"));
  add("", frac("Punkte nach 2. Aufschlag", "aufschlag2_gew", "aufschlag2_pkt"));
  add("", frac("Aufschlagspiele gewonnen", "aufschlagspiele_gew", "aufschlagspiele"));
  add("", frac("Breakbälle abgewehrt", "breakbaelle_abgewehrt", "breakbaelle_gegen"));
  add("asse", cnt("Asse", "asse"));
  add("sw", cnt("Service-Winner", "servicewinner"));
  add("df", cnt("Doppelfehler", "doppelfehler"));
  add("", blank);

  add("headReturn", head("Return"));
  add("rtPts", frac("Returnpunkte gewonnen", "return_gew", "return_pkt"));
  add("", frac("Punkte gegen 1. Aufschlag", "return1_gew", "return1_pkt"));
  add("", frac("Punkte gegen 2. Aufschlag", "return2_gew", "return2_pkt"));
  add("", frac("Returnspiele gewonnen", "returnspiele_gew", "returnspiele"));
  add("returnEnd", frac("Breakbälle verwertet", "breakbaelle_verwertet", "breakbaelle_chancen"));
  add("", blank);

  add("head2", head("Gewinnschläge & Fehler"));
  add("winner", cnt("Winner", "winner"));
  sub("", "Vorhand", "winner_vh");
  sub("", "Rückhand", "winner_rh");
  sub("", "Volley / Smash", "winner_vo");
  add("ue", cnt("Unforced Errors", "unforced"));
  sub("", "Vorhand", "unforced_vh");
  sub("", "Rückhand", "unforced_rh");
  sub("", "Volley / Smash", "unforced_vo");
  add("fe", cnt("Forced Errors", "forced"));
  sub("", "Vorhand", "forced_vh");
  sub("", "Rückhand", "forced_rh");
  sub("", "Volley / Smash", "forced_vo");
  add("none", cnt("Ohne Kategorie (gewonnene Punkte)", "ohne_kategorie"));
  add("", blank);
  add("head3", head("Bilanz"));
  add("plus", calc("Gewinnschläge (Ass + SW + Winner)",
    C("asse") + "+" + C("sw") + "+" + C("winner"), D("asse") + "+" + D("sw") + "+" + D("winner")));
  add("err", calc("Fehler (DF + UE + FE)",
    C("df") + "+" + C("ue") + "+" + C("fe"), D("df") + "+" + D("ue") + "+" + D("fe")));
  add("ratio", function (r) {
    formats.push(["C" + r + ":D" + r, "0.00"]);
    return ["Winner : Unforced Errors",
      "=IFERROR(" + C("winner") + "/" + C("ue") + ',"–")', "=IFERROR(" + D("winner") + "/" + D("ue") + ',"–")', "", "", ""];
  });
  add("net", function (r) {
    var row = calc("Gewinnschläge − (DF + UE)",
      C("plus") + "-" + C("df") + "-" + C("ue"), D("plus") + "-" + D("df") + "-" + D("ue"))(r);
    row[3] = ""; // a split bar makes no sense for values that can be negative
    formats.push(["C" + r + ":D" + r, "+0;-0;0"], ["F" + r + ":G" + r, "+0.0;-0.0;0.0"]);
    return row;
  });
  add("rating", function (r) {
    formats.push(["C" + r + ":D" + r, "0.0"]);
    return ["Performance Rating (0–10)", rating(C, D), rating(D, C), "", "", ""];
  });
  add("ratingNote", function () {
    return [
      "Performance Rating: 10 = nur Gewinnschläge, 0 = nur eigene Fehler, 5 = gleich viele. " +
        "Plus = Ass + Service-Winner + Winner + vom Gegner erzwungene Fehler (FE), " +
        "Minus = Doppelfehler + Unforced Errors; Wert = 10 × Plus / (Plus + Minus). " +
        "Angelehnt an die „Aggressive Margin“. „–“ bei weniger als " + RATING_MIN_ACTIONS + " Plus-/Minuspunkten.",
      "", "", "", "", "",
    ];
  });
  add("", blank);

  // where my points come from / how I lose them, each with its pie below
  var won = shareTable("won", "Woher kommen meine Punkte?", [
    ["Asse", C("asse"), COLOR_ME],
    ["Service-Winner", C("sw"), COLOR_ME],
    ["Winner", C("winner"), COLOR_ME],
    ["Doppelfehler Gegner", D("df"), COLOR_OPP],
    ["Unforced Errors Gegner", D("ue"), COLOR_OPP],
    ["Forced Errors Gegner", D("fe"), COLOR_OPP],
    ["Ohne Kategorie", C("none"), COLOR_NONE],
  ], "Gewonnene Punkte", [
    ["davon eigene Gewinnschläge", 0, 2, COLOR_ME],
    ["davon Fehler des Gegners", 3, 5, COLOR_OPP],
  ]);
  var wonPie = spaceForChart();
  var lost = shareTable("lost", "Wodurch verliere ich Punkte?", [
    ["Asse Gegner", D("asse"), COLOR_OPP],
    ["Service-Winner Gegner", D("sw"), COLOR_OPP],
    ["Winner Gegner", D("winner"), COLOR_OPP],
    ["Eigene Doppelfehler", C("df"), COLOR_ERR],
    ["Eigene Unforced Errors", C("ue"), COLOR_ERR],
    ["Eigene Forced Errors", C("fe"), COLOR_ERR],
    ["Ohne Kategorie", D("none"), COLOR_NONE],
  ], "Verlorene Punkte", [
    ["davon Gewinnschläge des Gegners", 0, 2, COLOR_OPP],
    ["davon eigene Fehler", 3, 5, COLOR_ERR],
  ]);
  var lostPie = spaceForChart();
  var main = specs.map(function (s) {
    return s[1](s[0]);
  });
  sheet.getRange(12, 2, main.length, 6).setValues(main);

  // ---- description of the selection (C10) ----
  var first = function (name) {
    return "INDEX(" + a(name) + ",1)";
  };
  var datesSel = "FILTER(VALUE(" + a("datum") + ")," + a("id") + '<>"")';
  var n = nMatches, w = nWins, l = nLosses, ab = nAborted;
  sheet.getRange("B10").setValue("Auswahl").setFontWeight("bold").setVerticalAlignment("top");
  sheet
    .getRange("C10")
    .setFormula(
      "=IFERROR(IF(" + n + '=0,"Keine Matches für diese Auswahl.",IF(OR($C$8="",$C$8="' + ALL_MATCHES + '"),' +
        n + "&IF(" + n + '=1," Match"," Matches")&" · "&' + w + '&" Siege · "&' + l + '&" Niederlagen"' +
        "&IF(" + ab + '>0," · "&' + ab + '&" abgebrochen","")' +
        '&" · "&TEXT(ARRAYFORMULA(MIN(' + datesSel + ')),"dd.mm.yy")&" – "&TEXT(ARRAYFORMULA(MAX(' + datesSel + ')),"dd.mm.yy"),' +
        first("format") + '&" · "&IF(' + first("einstand") + '="Ad","mit Vorteil","No-Ad")&" · "' +
        "&IF(" + first("status") + '="abgebrochen","abgebrochen beim Stand ",' + first("ergebnis") + '&" ")' +
        "&" + f.stand(first("stand")) + ')),"")'
    )
    .setFontStyle("italic")
    .setWrap(true);

  formats.forEach(function (x) {
    sheet.getRange(x[0]).setNumberFormat(x[1]);
  });

  // ---- styling ----
  var rows = function (from, to, c1, c2) {
    return sheet.getRange(c1 + from + ":" + c2 + to);
  };
  rows(12, R.rating, "C", "G").setHorizontalAlignment("center");
  // column colors first, header rows below overwrite them
  rows(R.ratingTop, R.rating, "C", "C").setFontColor(COLOR_ME).setFontWeight("bold");
  rows(R.ratingTop, R.rating, "D", "D").setFontColor(COLOR_OPP).setFontWeight("bold");
  rows(R.punkte, R.rating, "F", "G").setFontColor("#757575");

  // ratings at the top: Gesamt big, the others a bit smaller,
  // key figures merged over all rating rows
  rows(R.ratingTop, R.rRh, "B", "G").setBackground("#f1f8e9").setVerticalAlignment("middle");
  rows(R.ratingTop, R.rRh, "B", "B").setFontWeight("bold");
  rows(R.ratingTop, R.ratingTop, "C", "D").setFontSize(24);
  sheet.setRowHeight(R.ratingTop, 52);
  rows(R.rServe, R.rRh, "C", "D").setFontSize(15);
  [R.rServe, R.rReturn, R.rVh, R.rRh].forEach(function (r) {
    sheet.setRowHeight(r, 30);
  });
  rows(R.rServe, R.rRh, "B", "D").setBorder(true, null, null, null, null, true, "#dcedc8", null);
  ["E", "F", "G"].forEach(function (c) {
    rows(R.ratingTop, R.rRh, c, c).merge().setFontSize(13).setFontWeight("bold").setWrap(true)
      .setVerticalAlignment("middle");
  });
  rows(R.ratingTop, R.rRh, "E", "E").setBorder(null, true, null, null, null, null, "#c5e1a5", null);
  rows(R.ratingHead, R.ratingHead, "B", "G").setWrap(true).setVerticalAlignment("middle");
  rows(R.ratingsNote, R.ratingsNote, "B", "G").merge().setWrap(true).setFontSize(9)
    .setFontColor("#757575").setFontStyle("italic").setVerticalAlignment("top");
  sheet.setRowHeight(R.ratingsNote, 64);

  [R.ratingHead, R.head1, R.headServe, R.headReturn, R.head2, R.head3].forEach(function (r) {
    rows(r, r, "B", "G").setBackground(COLOR_ME).setFontColor("#ffffff").setFontWeight("bold");
  });
  [[R.punkte, R.saetze], [R.svPts, R.df], [R.rtPts, R.returnEnd], [R.winner, R.none], [R.plus, R.rating]]
    .forEach(function (x) {
      rows(x[0], x[1], "B", "G").setBorder(null, null, true, null, null, true, "#e0e0e0", null);
    });
  subRows.forEach(function (r) {
    rows(r, r, "B", "B").setFontColor("#757575").setFontStyle("italic");
    rows(r, r, "C", "D").setFontWeight("normal");
  });
  // rating row stands out
  rows(R.rating, R.rating, "B", "G").setBackground("#e8f5e9").setFontSize(12).setFontWeight("bold");
  sheet.setRowHeight(R.rating, 36);
  rows(R.rating, R.rating, "B", "D").setVerticalAlignment("middle");
  rows(R.ratingNote, R.ratingNote, "B", "G").merge().setWrap(true).setFontSize(9)
    .setFontColor("#757575").setFontStyle("italic").setVerticalAlignment("top");
  sheet.setRowHeight(R.ratingNote, 48);
  [won, lost].forEach(function (t) {
    rows(t.top, t.top, "B", "E").setBackground(COLOR_ME).setFontColor("#ffffff").setFontWeight("bold");
    rows(t.top, t.last, "C", "D").setHorizontalAlignment("center");
    rows(t.top + 1, t.last, "B", "E").setBorder(null, null, true, null, null, true, "#e0e0e0", null);
    rows(t.sumRow, t.sumRow, "B", "E").setFontWeight("bold").setBorder(true, null, null, null, null, null, COLOR_NONE, null);
    rows(t.sumRow + 1, t.last, "B", "B").setFontStyle("italic");
  });

  // ---- pie charts, each below its table ----
  var pie = function (t, row, title, colors) {
    sheet.insertChart(
      sheet
        .newChart()
        .setChartType(Charts.ChartType.PIE)
        .addRange(rows(t.top, t.top + t.items, "B", "C"))
        .setNumHeaders(1)
        .setPosition(row, 2, 0, 4)
        .setOption("title", title)
        .setOption("pieHole", 0.4)
        .setOption("colors", colors)
        .setOption("width", 640)
        .setOption("height", 340)
        .build()
    );
  };
  pie(won, wonPie, "Woher kommen meine Punkte?",
    ["#1b5e20", "#43a047", "#81c784", "#e65100", "#fb8c00", "#ffcc80", COLOR_NONE]);
  pie(lost, lostPie, "Wodurch verliere ich Punkte?",
    ["#e65100", "#fb8c00", "#ffcc80", "#b71c1c", "#e53935", "#ef9a9a", COLOR_NONE]);
}
