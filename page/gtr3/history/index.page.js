// Match list with filter (Alle / Vollständig / Abgebrochen).
// Tap "Summe" for the summed statistics of the filtered matches, or a
// match for its own statistics. Newest match first.
//
// "Löschen" switches to delete mode (param.mode = "delete"): tapping a
// match opens a confirmation (param.confirm = id). All switches use
// reloadPage, like the filter, so the list is always rebuilt and the
// page stack stays home -> history.
import { filterEntries, formatDate, listScore } from "../../../utils/tennis";
import { loadIndex, deleteMatch } from "../../../utils/storage";
import { PAGES, COLORS, FILTER_LABELS, FILTER_ORDER, text, parseParam, toast } from "../../../utils/ui";

const BTN_X = px(77);
const BTN_W = px(300);
// Match entries are wider: they scroll through the wide middle of the screen.
const ENTRY_X = px(57);
const ENTRY_W = px(340);
const ENTRY_STEP = px(82);

let filter = "all";
let mode = "list"; // "list" | "delete" | "confirm"
let confirmId = null;

function button(y, h, label, color, size, onClick, x, w) {
  return hmUI.createWidget(hmUI.widget.BUTTON, {
    x: x || BTN_X,
    y,
    w: w || BTN_W,
    h,
    radius: Math.floor(h / 2),
    normal_color: color,
    press_color: COLORS.undo,
    text: label,
    text_size: size,
    color: COLORS.white,
    click_func: onClick,
  });
}

function reload(extra) {
  hmApp.reloadPage({ url: PAGES.history, param: JSON.stringify({ filter, ...extra }) });
}

// "20.11. Huber 2:1" (complete: sets) or "20.11. Huber 6:4 3:2" (aborted:
// actual standing). Aborted entries are grey.
function entryLabel(e) {
  const day = formatDate(e.date).slice(0, 6); // "20.11."
  const name = (e.opponent || "Gegner").slice(0, 10);
  return day + " " + name + " " + listScore(e);
}

function entryColor(e) {
  if (e.status === "aborted") return COLORS.undo;
  return e.winner === "me" ? COLORS.skip : COLORS.opp;
}

function entries(list, y, onTap) {
  list.forEach((e) => {
    button(y, px(72), entryLabel(e), entryColor(e), px(24), () => onTap(e), ENTRY_X, ENTRY_W);
    y += ENTRY_STEP;
  });
  // Spacer so the last entry can be scrolled into the wide screen middle.
  text({ x: px(77), y: y + px(100), w: px(300), h: px(20), text: "" });
}

function buildList(list) {
  text({ x: px(77), y: px(26), w: px(300), h: px(52), text: "Matches", text_size: px(32) });

  // Cycles through the filters by reloading this page.
  button(px(84), px(70), "Filter: " + FILTER_LABELS[filter], COLORS.slot, px(28), () => {
    const next = FILTER_ORDER[(FILTER_ORDER.indexOf(filter) + 1) % FILTER_ORDER.length];
    filter = next;
    reload({});
  });

  // Export always covers all matches (the status column tells them apart).
  button(px(164), px(70), "Export", COLORS.skip, px(28), () => {
    hmApp.gotoPage({ url: PAGES.export, param: "" });
  });

  if (!list.length) {
    text({ x: px(77), y: px(256), w: px(300), h: px(60), text: "Keine Matches", color: COLORS.dim });
    return;
  }

  button(px(244), px(70), "Summe (" + list.length + ")", COLORS.me, px(28), () => {
    hmApp.gotoPage({ url: PAGES.stats, param: JSON.stringify({ from: "history", filter }) });
  });

  button(px(324), px(70), "Löschen", COLORS.undo, px(28), () => reload({ mode: "delete" }));

  entries(list, px(410), (e) => {
    hmApp.gotoPage({ url: PAGES.stats, param: JSON.stringify({ from: "history", id: e.id }) });
  });
}

function buildDelete(list) {
  text({ x: px(77), y: px(26), w: px(300), h: px(52), text: "Löschen", text_size: px(32), color: COLORS.opp });
  text({ x: px(77), y: px(78), w: px(300), h: px(36), text: "Match antippen", text_size: px(24), color: COLORS.dim });

  button(px(124), px(70), "Fertig", COLORS.skip, px(28), () => reload({}));

  if (!list.length) {
    text({ x: px(77), y: px(256), w: px(300), h: px(60), text: "Keine Matches", color: COLORS.dim });
    return;
  }
  entries(list, px(214), (e) => reload({ confirm: e.id }));
}

function buildConfirm(e) {
  text({ x: px(77), y: px(70), w: px(300), h: px(52), text: "Match löschen?", text_size: px(32), color: COLORS.opp });
  text({ x: px(47), y: px(130), w: px(360), h: px(40), text: entryLabel(e), text_size: px(26) });
  text({
    x: px(67),
    y: px(172),
    w: px(320),
    h: px(36),
    text: "Auf der Uhr endgültig",
    text_size: px(22),
    color: COLORS.dim,
  });

  button(px(226), px(80), "Ja, löschen", COLORS.opp, px(30), () => {
    deleteMatch(e.id);
    toast("Gelöscht");
    reload({ mode: "delete" });
  });
  button(px(322), px(80), "Abbrechen", COLORS.slot, px(30), () => reload({ mode: "delete" }));
}

Page({
  onInit(param) {
    const p = parseParam(param);
    filter = FILTER_LABELS[p.filter] ? p.filter : "all";
    confirmId = p.confirm !== undefined && p.confirm !== null ? p.confirm : null;
    if (confirmId !== null) mode = "confirm";
    else mode = p.mode === "delete" ? "delete" : "list";
  },

  build() {
    try {
      hmUI.setLayerScrolling(mode !== "confirm");
    } catch (e) {
      // ignore
    }
    const list = filterEntries(loadIndex(), filter);

    if (mode === "confirm") {
      const e = list.filter((x) => x.id === confirmId)[0];
      if (e) {
        buildConfirm(e);
        return;
      }
      mode = "delete"; // already gone: show the delete list instead
    }
    if (mode === "delete") buildDelete(list);
    else buildList(list);
  },
});
