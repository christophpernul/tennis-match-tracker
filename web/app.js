// Tennis Tracker - phone app (installable web app).
// Same rules, questions and statistics as the watch: all scoring comes
// from utils/tennis.js. Views (hash routes):
//   #home              start menu
//   #setup             opponent -> format -> Ad/No-Ad -> first server
//   #match             score, point input, questions, menu
//   #stats/match       current match (back -> match screen)
//   #stats/ended       current match after "Match beenden" (back -> home)
//   #stats/id/<id>     one match of the list
//   #stats/sum/<f>     sum over the filtered list (all|complete|aborted)
//   #history/<f>       match list with filter, sum, delete
//   #settings          Apps Script URL + token, sync
import {
  FORMATS,
  FORMAT_ORDER,
  newMatch,
  replay,
  currentServer,
  pointLabels,
  setLine,
  categoryOptions,
  aggregate,
  filterEntries,
  formatDate,
  listScore,
  recentOpponents,
  summarize,
  STROKE_CATEGORIES,
} from "../utils/tennis.js";
import * as store from "./store.js";
import { sync, onSyncChange, isSyncing, isConfigured, pendingCount } from "./sync.js";

const SERVE_TIMEOUT_S = 3;
const CAT_TIMEOUT_S = 6;
const STROKE_TIMEOUT_S = 3;
const NAME_MAX = 20;

const FILTER_LABELS = { all: "Alle", complete: "Vollständig", aborted: "Abgebrochen" };
const FILTER_ORDER = ["all", "complete", "aborted"];

const app = document.getElementById("app");
let cleanup = null;

// Inside the Android APK (android/): native helpers for screen and vibration.
const native = window.TennisAndroid || null;

// ---------- helpers ----------

// h("div.cls", {onclick}, child, "text", ...)
function h(sel, attrs, ...children) {
  const [tag, ...classes] = sel.split(".");
  const el = document.createElement(tag || "div");
  if (classes.length) el.className = classes.join(" ");
  if (attrs) {
    Object.keys(attrs).forEach((k) => {
      const v = attrs[k];
      if (v === undefined || v === null || v === false) return;
      if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else if (k === "style") el.style.cssText = v;
      else if (k === "text") el.textContent = v;
      else el.setAttribute(k, v === true ? "" : v);
    });
  }
  children.flat().forEach((c) => {
    if (c === null || c === undefined || c === false) return;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  });
  return el;
}

function btn(label, cls, onclick, attrs) {
  return h("button.btn" + (cls ? "." + cls.split(" ").join(".") : ""), { type: "button", onclick, ...attrs }, label);
}

function buzz(ms) {
  try {
    if (native) native.vibrate(String(ms));
    else if (navigator.vibrate) navigator.vibrate(ms);
  } catch (e) {
    // ignore
  }
}

let toastTimer = null;
function toast(msg) {
  let t = document.getElementById("toast");
  if (!t) {
    t = h("div.toast", { id: "toast" });
    document.body.append(t);
  }
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 2200);
}

function opponentLabel(name) {
  return name || "Gegner";
}

function header(title, backTo) {
  return h(
    "header.bar",
    null,
    backTo ? btn("‹", "icon", () => back(backTo), { "aria-label": "Zurück" }) : h("span.icon-space"),
    h("h1", null, title),
    h("span.icon-space")
  );
}

// ---------- navigation ----------
// history.state.n counts the app's own entries, so "back" only leaves the
// app when there is nothing of ours to go back to.

function depth() {
  return (history.state && history.state.n) || 0;
}

function go(hash) {
  history.pushState({ n: depth() + 1 }, "", hash);
  route();
}

function replace(hash) {
  history.replaceState({ n: depth() }, "", hash);
  route();
}

function back(fallback) {
  if (depth() > 0) history.back();
  else replace(fallback);
}

window.addEventListener("popstate", route);

function route() {
  if (cleanup) {
    cleanup();
    cleanup = null;
  }
  closeModal();
  const parts = location.hash.replace(/^#\/?/, "").split("/");
  app.replaceChildren();
  app.className = "";
  window.scrollTo(0, 0);
  let c = null;
  switch (parts[0]) {
    case "setup":
      c = viewSetup();
      break;
    case "match":
      c = viewMatch();
      break;
    case "stats":
      c = viewStats(parts[1], parts[2]);
      break;
    case "history":
      c = viewHistory(FILTER_LABELS[parts[1]] ? parts[1] : "all");
      break;
    case "settings":
      c = viewSettings();
      break;
    default:
      c = viewHome();
  }
  cleanup = c || null;
}

// ---------- modal ----------

let modalEl = null;

function closeModal() {
  if (modalEl) {
    modalEl.remove();
    modalEl = null;
  }
}

function modal(...children) {
  closeModal();
  modalEl = h("div.modal", null, h("div.modal-box", null, ...children));
  document.body.append(modalEl);
  return modalEl;
}

// ---------- sync status ----------

function syncLine() {
  const el = h("p.sync-line");
  const update = () => {
    if (!isConfigured()) {
      el.textContent = "Google Sheet nicht verbunden (Einstellungen)";
      el.className = "sync-line dim";
      return;
    }
    if (isSyncing()) {
      el.textContent = "Synchronisiere …";
      el.className = "sync-line dim";
      return;
    }
    const info = store.loadSyncInfo();
    const n = pendingCount();
    el.textContent = (info.text || "Noch nicht synchronisiert") + (n ? " · " + n + " wartend" : "");
    el.className = "sync-line " + (info.ok ? "dim" : "err");
  };
  update();
  return { el, update };
}

// Sync in the background if the sheet is configured; `then` after it.
function autoSync(then) {
  if (!isConfigured() || navigator.onLine === false) return;
  sync().then(() => then && then());
}

// ---------- home ----------

function viewHome() {
  const m = store.loadMatch();
  const open = m && !m.finished;
  const line = syncLine();
  const off = onSyncChange(line.update);

  app.append(
    h(
      "main.home",
      null,
      h("div.logo", null, h("img", { src: "icons/icon-192.png", alt: "" })),
      h("h1.title", null, "Tennis Tracker"),
      open
        ? btn(
            h("span", null, "Fortsetzen", h("small", null, opponentLabel(m.opponent) + " · " + setLine(replay(m)))),
            "big me",
            () => go("#match")
          )
        : null,
      btn("Neues Match", "big " + (open ? "slot" : "me"), () => go("#setup")),
      btn("Statistik", "big slot", () => go("#history/all")),
      btn("Einstellungen", "big undo", () => go("#settings")),
      line.el
    )
  );
  autoSync();
  return off;
}

// ---------- setup ----------

// An unfinished match with points is archived as "aborted" instead of
// being overwritten (like on the watch).
function archiveOpenMatch() {
  const old = store.loadMatch();
  if (!old || old.finished || !old.points.length) return;
  old.aborted = true;
  old.finished = true;
  old.finishedAt = Date.now();
  store.saveMatch(old);
  store.archiveMatch(old);
}

function viewSetup() {
  const cfg = { opponent: "", format: null, ad: true };
  const steps = ["opponent"];
  const body = h("main.list");
  const title = h("h1");
  app.append(
    h("header.bar", null, btn("‹", "icon", () => prev(), { "aria-label": "Zurück" }), title, h("span.icon-space")),
    body
  );

  function prev() {
    if (steps.length > 1) {
      steps.pop();
      render();
    } else back("#home");
  }

  function next(step) {
    steps.push(step);
    render();
  }

  function start(firstServer) {
    archiveOpenMatch();
    const m = newMatch(cfg.format, cfg.ad, firstServer, Date.now(), cfg.opponent);
    if (!store.saveMatch(m)) toast("Speichern fehlgeschlagen");
    replace("#match");
  }

  function render() {
    const step = steps[steps.length - 1];
    body.replaceChildren();
    if (step === "opponent") {
      title.textContent = "Gegner";
      const input = h("input.input", {
        type: "text",
        placeholder: "Name",
        maxlength: String(NAME_MAX),
        autocapitalize: "words",
        autocomplete: "off",
        enterkeyhint: "next",
        value: cfg.opponent,
      });
      const ok = () => {
        cfg.opponent = input.value.replace(/\s+/g, " ").trim().slice(0, NAME_MAX);
        if (!cfg.opponent) {
          input.focus();
          return;
        }
        next("format");
      };
      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") ok();
      });
      const recent = recentOpponents(store.allEntries(), 8);
      body.append(
        ...[
          h("div.row", null, input, btn("Weiter", "skip", ok)),
          recent.length ? h("p.label", null, "Zuletzt gespielt") : null,
          recent.map((n, i) =>
            btn(n, i % 2 ? "undo" : "slot", () => {
              cfg.opponent = n;
              next("format");
            })
          ),
          btn("Ohne Name", "undo", () => {
            cfg.opponent = "";
            next("format");
          }),
        ]
          .flat()
          .filter(Boolean)
      );
    } else if (step === "format") {
      title.textContent = "Format";
      FORMAT_ORDER.forEach((key, i) =>
        body.append(
          btn(FORMATS[key].label, i % 2 ? "undo" : "slot", () => {
            cfg.format = key;
            // Ad/No-Ad is irrelevant for a pure match tiebreak.
            if (FORMATS[key].mtbOnly) {
              cfg.ad = true;
              next("server");
            } else next("ad");
          })
        )
      );
    } else if (step === "ad") {
      title.textContent = "Einstand";
      body.append(
        btn("Mit Vorteil", "slot", () => {
          cfg.ad = true;
          next("server");
        }),
        btn("No-Ad", "undo", () => {
          cfg.ad = false;
          next("server");
        })
      );
    } else {
      title.textContent = "Wer schlägt auf?";
      body.append(btn("Ich", "me", () => start("me")), btn(opponentLabel(cfg.opponent), "opp", () => start("opp")));
    }
  }

  render();
  return null;
}

// ---------- match ----------

const POSITIVE = { ace: true, sw: true, winner: true };
const STROKES = ["vh", "rh", "vo"];
const STROKE_LABELS = ["Vorhand", "Rückhand", "Volley / Smash"];
const SERVE_LABELS = ["1. Aufschlag", "2. Aufschlag", "Doppelfehler"];

let wakeLock = null;

async function keepAwake() {
  if (native) {
    native.keepScreenOn(true);
    return;
  }
  try {
    if ("wakeLock" in navigator && document.visibilityState === "visible" && !wakeLock) {
      wakeLock = await navigator.wakeLock.request("screen");
      wakeLock.addEventListener("release", () => (wakeLock = null));
    }
  } catch (e) {
    wakeLock = null;
  }
}

function releaseWake() {
  if (native) {
    native.keepScreenOn(false);
    return;
  }
  if (wakeLock) {
    wakeLock.release().catch(() => {});
    wakeLock = null;
  }
}

function viewMatch() {
  const match = store.loadMatch();
  if (!match) {
    replace("#home");
    return null;
  }
  let s = null;
  const oppLabel = match.opponent ? match.opponent.toUpperCase() : "GEGNER";
  const overlay = { open: false, stage: null, winner: null, server: null, timer: null, left: 0 };
  app.className = "match-mode";

  function recompute() {
    s = replay(match);
    const done = !!s.winner || !!match.aborted;
    if (done !== match.finished) {
      match.finished = done;
      match.finishedAt = done ? Date.now() : null;
    }
  }

  function persist() {
    if (!store.saveMatch(match)) toast("Speichern fehlgeschlagen");
  }

  // A finished match is in the list, an undo of the winning point removes it.
  function syncArchive(wasFinished) {
    if (match.finished && match.points.length) store.archiveMatch(match);
    else if (wasFinished && !match.finished) store.unarchiveMatch(match.id);
  }

  // --- DOM ---
  const el = {};
  el.setLine = h("div.setline");
  el.labelMe = h("div.plabel");
  el.labelOpp = h("div.plabel");
  el.me = h("div.pts");
  el.opp = h("div.pts");
  const areaMe = h("div.area.me", { role: "button", "aria-label": "Punkt ich" }, el.labelMe, el.me);
  const areaOpp = h("div.area.opp", { role: "button", "aria-label": "Punkt Gegner" }, el.labelOpp, el.opp);
  // pointerdown reacts on first contact, like CLICK_DOWN on the watch
  areaMe.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    addPoint("me");
  });
  areaOpp.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    addPoint("opp");
  });

  el.overlay = h("div.overlay.hidden");
  el.menu = h("div.overlay.hidden");

  app.append(
    h(
      "div.match",
      null,
      h(
        "div.topbar",
        null,
        btn("Statistik", "small slot", () => {
          hideOverlay();
          go("#stats/match");
        }),
        el.setLine,
        btn("Menü", "small undo", () => showMenu("main"))
      ),
      h("div.areas", null, areaMe, areaOpp),
      btn("UNDO", "undo-btn undo", undo)
    ),
    el.overlay,
    el.menu
  );

  function render() {
    el.setLine.textContent = (match.aborted ? "Abbruch " : "") + setLine(s);
    if (s.winner) {
      el.me.textContent = String(s.setsWon.me);
      el.opp.textContent = String(s.setsWon.opp);
      el.labelMe.textContent = s.winner === "me" ? "ICH – SIEG" : "ICH";
      el.labelOpp.textContent = s.winner === "opp" ? oppLabel + " – SIEG" : oppLabel;
      el.labelMe.classList.remove("serving");
      el.labelOpp.classList.remove("serving");
      return;
    }
    const p = pointLabels(s);
    el.me.textContent = p.me;
    el.opp.textContent = p.opp;
    const server = currentServer(s);
    el.labelMe.textContent = server === "me" ? "ICH (A)" : "ICH";
    el.labelOpp.textContent = server === "opp" ? oppLabel + " (A)" : oppLabel;
    el.labelMe.classList.toggle("serving", server === "me");
    el.labelOpp.classList.toggle("serving", server === "opp");
  }

  // --- questions after a point: serve -> category -> stroke ---

  function sideName(who) {
    return who === "me" ? "ICH" : oppLabel;
  }

  function catLabel(cat, winner) {
    const errBy = winner === "me" ? "Gegner" : "Ich";
    switch (cat) {
      case "ace":
        return "Ass";
      case "sw":
        return "Service-Winner";
      case "df":
        return "Doppelfehler";
      case "winner":
        return "Winner";
      case "ue":
        return "UE " + errBy;
      case "fe":
        return "FE " + errBy;
    }
    return cat;
  }

  function lastPoint() {
    return match.points[match.points.length - 1];
  }

  function stopTimer() {
    if (overlay.timer !== null) {
      clearInterval(overlay.timer);
      overlay.timer = null;
    }
  }

  const TIMEOUT = { serve: SERVE_TIMEOUT_S, cat: CAT_TIMEOUT_S, stroke: STROKE_TIMEOUT_S };

  function openOverlay(winner, server) {
    overlay.open = true;
    overlay.winner = winner;
    overlay.server = server;
    showStage("serve");
  }

  function showStage(stage) {
    const winner = overlay.winner;
    overlay.stage = stage;
    overlay.left = TIMEOUT[stage];
    let title = "Punkt " + sideName(winner);
    let tone = winner === "me" ? "t-me" : "t-opp";
    let content;
    if (stage === "serve") {
      // double fault only possible if the receiver won the point
      const df = winner !== overlay.server;
      content = h(
        "div.q-rows",
        null,
        SERVE_LABELS.slice(0, df ? 3 : 2).map((label, i) => btn(label, i === 2 ? "cat-red" : "slot", () => pickServe(i)))
      );
    } else if (stage === "cat") {
      // green column (point won actively) on the side of the point
      // winner, red column (error of the point loser) on the other side
      const all = categoryOptions(winner, overlay.server, !!lastPoint().s);
      const good = all.filter((c) => POSITIVE[c]).map((c) => btn(catLabel(c, winner), "cat-green", () => pickCategory(c)));
      const bad = all.filter((c) => !POSITIVE[c]).map((c) => btn(catLabel(c, winner), "cat-red", () => pickCategory(c)));
      const left = h("div.q-col", null, winner === "me" ? good : bad);
      const right = h("div.q-col", null, winner === "me" ? bad : good);
      content = h("div.q-cols", null, left, right);
    } else {
      const c = lastPoint().c;
      title = c === "winner" ? "Winner " + sideName(winner) : catLabel(c, winner);
      tone = c === "winner" ? "t-green" : "t-red";
      content = h(
        "div.q-stroke",
        null,
        h("div.q-cols", null, btn(STROKE_LABELS[0], "slot tall", () => pickStroke(0)), btn(STROKE_LABELS[1], "slot tall", () => pickStroke(1))),
        btn(STROKE_LABELS[2], "slot", () => pickStroke(2))
      );
    }
    const okBtn = btn("OK " + overlay.left, "slot", () => skipStage());
    el.overlay.replaceChildren(
      h("div.q-title." + tone, null, title),
      content,
      h("div.q-bottom", null, btn("UNDO", "undo", undo), okBtn)
    );
    el.overlay.classList.remove("hidden");

    stopTimer();
    overlay.timer = setInterval(() => {
      overlay.left -= 1;
      if (overlay.left <= 0) skipStage();
      else okBtn.textContent = "OK " + overlay.left;
    }, 1000);
  }

  // "OK" or timeout: go on without the answer to this question.
  function skipStage() {
    if (!overlay.open) return;
    if (overlay.stage === "serve") showStage("cat");
    else closeOverlay();
  }

  function hideOverlay() {
    stopTimer();
    if (!overlay.open) return;
    overlay.open = false;
    overlay.stage = null;
    el.overlay.classList.add("hidden");
    el.overlay.replaceChildren();
  }

  function closeOverlay() {
    if (!overlay.open) return;
    hideOverlay();
    if (match.finished) go("#stats/match");
  }

  function savePointInfo() {
    persist();
    if (match.finished) syncArchive(true); // update stats of the archived match
    buzz(15);
  }

  // i: 0 = 1st serve, 1 = 2nd serve, 2 = double fault
  function pickServe(i) {
    if (!overlay.open || overlay.stage !== "serve") return;
    const p = lastPoint();
    p.s = i === 0 ? 1 : 2;
    if (i === 2) p.c = "df";
    savePointInfo();
    if (i === 2) closeOverlay();
    else showStage("cat");
  }

  function pickCategory(cat) {
    if (!overlay.open || overlay.stage !== "cat") return;
    lastPoint().c = cat;
    savePointInfo();
    if (STROKE_CATEGORIES[cat]) showStage("stroke");
    else closeOverlay();
  }

  function pickStroke(i) {
    if (!overlay.open || overlay.stage !== "stroke") return;
    lastPoint().h = STROKES[i];
    savePointInfo();
    closeOverlay();
  }

  // --- actions ---

  function addPoint(who) {
    if (menuOpen) return;
    hideOverlay();
    if (match.finished) {
      buzz([20, 60, 20]);
      return;
    }
    const was = match.finished;
    match.points.push({ w: who, c: null });
    recompute();
    persist();
    syncArchive(was);
    render();
    buzz(40);
    keepAwake();
    openOverlay(who, s.log[s.log.length - 1].server);
  }

  function undo() {
    if (menuOpen) return;
    hideOverlay();
    if (!match.points.length || match.aborted) {
      buzz([20, 60, 20]);
      return;
    }
    const was = match.finished;
    match.points.pop();
    recompute();
    persist();
    syncArchive(was);
    render();
    buzz(80);
    keepAwake();
  }

  // --- menu: continue / pause / end ---

  let menuOpen = false;
  const MENU = {
    main: {
      title: "Match",
      slots: [
        { label: "Weiterspielen", act: () => closeMenu() },
        { label: "Pausieren", act: () => pauseMatch() },
        { label: "Match beenden", red: true, act: () => showMenu("confirm") },
      ],
    },
    // "Ja" sits at a different spot than "Match beenden", so a double tap
    // cannot end the match by accident.
    confirm: {
      title: "Wirklich beenden?",
      slots: [{ label: "Ja, beenden", red: true, act: () => abortMatch() }, null, { label: "Nein", act: () => closeMenu() }],
    },
  };

  function showMenu(mode) {
    hideOverlay();
    if (match.finished && mode === "main") {
      // nothing to pause or end any more
      replace("#home");
      return;
    }
    menuOpen = true;
    const def = MENU[mode];
    el.menu.replaceChildren(
      h("div.q-title", null, def.title),
      h(
        "div.q-rows",
        null,
        def.slots.map((slot) => (slot ? btn(slot.label, slot.red ? "slot red-text" : "slot", slot.act) : h("div.btn-gap")))
      )
    );
    el.menu.classList.remove("hidden");
  }

  function closeMenu() {
    menuOpen = false;
    el.menu.classList.add("hidden");
    el.menu.replaceChildren();
  }

  // Leave the match; it stays open and can be resumed from home.
  function pauseMatch() {
    closeMenu();
    replace("#home");
  }

  function abortMatch() {
    closeMenu();
    match.aborted = true;
    recompute();
    persist();
    if (!match.points.length) {
      toast("Match ohne Punkte verworfen");
      replace("#home");
      return;
    }
    syncArchive(false);
    buzz(200);
    autoSync();
    replace("#stats/ended");
  }

  const onVisible = () => {
    if (document.visibilityState === "visible") keepAwake();
  };
  document.addEventListener("visibilitychange", onVisible);

  recompute();
  render();
  keepAwake();

  return () => {
    stopTimer();
    releaseWake();
    document.removeEventListener("visibilitychange", onVisible);
    // a finished match goes to the sheet as soon as the match screen is left
    if (match.finished) autoSync();
  };
}

// ---------- statistics ----------

function pct(won, total) {
  return total ? Math.round((won * 100) / total) + "%" : "–";
}

function ratio(a, b) {
  return (a || 0) + "/" + (b || 0);
}

function singleView(e) {
  let title = "Laufendes Match";
  if (e.status === "aborted") title = "Abgebrochen";
  else if (e.winner === "me") title = "Sieg";
  else if (e.winner === "opp") title = "Niederlage";
  const fmt = FORMATS[e.format] ? FORMATS[e.format].label : "";
  return {
    title,
    tone: e.status === "aborted" ? "" : e.winner === "me" ? "win" : e.winner === "opp" ? "loss" : "",
    line1: e.setLine,
    line2: formatDate(e.date) + "  " + opponentLabel(e.opponent),
    line3: fmt + (e.ad ? "" : ", No-Ad") + (e.src === "phone" ? " · Handy" : ""),
    oppHead: e.opponent ? e.opponent.slice(0, 10) : "Gegner",
    me: e.me,
    opp: e.opp,
  };
}

function aggregateView(filter) {
  const a = aggregate(filterEntries(store.allEntries(), filter));
  return {
    title: "Summe: " + FILTER_LABELS[filter],
    tone: "",
    line1: a.count + (a.count === 1 ? " Match" : " Matches"),
    line2:
      a.wins + (a.wins === 1 ? " Sieg / " : " Siege / ") +
      a.losses + (a.losses === 1 ? " Niederlage / " : " Niederlagen / ") +
      a.aborted + " abgebr.",
    line3: "",
    oppHead: "Gegner",
    me: a.me,
    opp: a.opp,
  };
}

function statRows(me, op) {
  const v = (x, k) => x[k] || 0;
  return [
    ["Punkte", me.points, op.points],
    ["Aufschlag gewonnen", pct(me.serveWon, me.servePts), pct(op.serveWon, op.servePts)],
    ["Return gewonnen", pct(me.returnWon, me.returnPts), pct(op.returnWon, op.returnPts)],
    ["Asse", me.ace, op.ace],
    ["Doppelfehler", me.df, op.df],
    ["Service-Winner", me.sw, op.sw],
    ["Winner", me.winner, op.winner],
    ["Unforced Errors", me.ue, op.ue],
    ["Forced Errors", me.fe, op.fe],
    ["Ohne Kategorie", me.none, op.none],
    null,
    ["1. Aufschlag", pct(v(me, "serve1"), v(me, "serve1") + v(me, "serve2")), pct(v(op, "serve1"), v(op, "serve1") + v(op, "serve2"))],
    ["Punkte 1. Aufschlag", pct(v(me, "serve1Won"), v(me, "serve1")), pct(v(op, "serve1Won"), v(op, "serve1"))],
    ["Punkte 2. Aufschlag", pct(v(me, "serve2Won"), v(me, "serve2")), pct(v(op, "serve2Won"), v(op, "serve2"))],
    ["Return 1. Aufschlag", pct(v(me, "ret1Won"), v(me, "ret1")), pct(v(op, "ret1Won"), v(op, "ret1"))],
    ["Return 2. Aufschlag", pct(v(me, "ret2Won"), v(me, "ret2")), pct(v(op, "ret2Won"), v(op, "ret2"))],
    ["Aufschlagspiele", ratio(me.svcGamesWon, me.svcGames), ratio(op.svcGamesWon, op.svcGames)],
    ["Breakbälle", ratio(me.bpWon, me.bpChances), ratio(op.bpWon, op.bpChances)],
    null,
    ["Winner VH/RH", ratio(me.winnerVh, me.winnerRh), ratio(op.winnerVh, op.winnerRh)],
    ["UE VH/RH", ratio(me.ueVh, me.ueRh), ratio(op.ueVh, op.ueRh)],
    ["FE VH/RH", ratio(me.feVh, me.feRh), ratio(op.feVh, op.feRh)],
    ["Volley W/UE/FE", v(me, "winnerVo") + "/" + v(me, "ueVo") + "/" + v(me, "feVo"), v(op, "winnerVo") + "/" + v(op, "ueVo") + "/" + v(op, "feVo")],
  ];
}

function viewStats(kind, arg) {
  let view = null;
  let backTo = "#history/all";
  if (kind === "match" || kind === "ended") {
    const m = store.loadMatch();
    view = m ? singleView(summarize(m)) : null;
    backTo = kind === "match" ? "#match" : "#home";
  } else if (kind === "sum") {
    view = aggregateView(FILTER_LABELS[arg] ? arg : "all");
    backTo = "#history/" + arg;
  } else if (kind === "id") {
    const e = store.allEntries().filter((x) => String(x.id) === String(arg))[0];
    view = e ? singleView(e) : null;
  }

  const goBack = () => {
    if (kind === "ended") replace("#home");
    else back(backTo);
  };
  app.append(h("header.bar", null, btn("‹", "icon", goBack, { "aria-label": "Zurück" }), h("h1", null, "Statistik"), h("span.icon-space")));

  if (!view) {
    app.append(h("main.list", null, h("p.empty", null, "Keine Daten")));
    return null;
  }
  const table = h(
    "table.stats",
    null,
    h("thead", null, h("tr", null, h("th"), h("th.me", null, "Ich"), h("th.opp", null, view.oppHead))),
    h(
      "tbody",
      null,
      statRows(view.me, view.opp).map((r) =>
        r ? h("tr", null, h("td", null, r[0]), h("td.me", null, String(r[1])), h("td.opp", null, String(r[2]))) : h("tr.sep", null, h("td", { colspan: "3" }))
      )
    )
  );
  app.append(
    h(
      "main.stats-page",
      null,
      h("h2.result." + (view.tone || "none"), null, view.title),
      h("p.setline-big", null, view.line1),
      h("p", null, view.line2),
      view.line3 ? h("p.dim", null, view.line3) : null,
      table,
      kind === "match" ? btn("Zurück zum Match", "slot", goBack) : null,
      kind === "ended" ? btn("Fertig", "skip", goBack) : null
    )
  );
  return null;
}

// ---------- history ----------

function entryRow(e, onTap) {
  const cls = e.status === "aborted" ? "aborted" : e.winner === "me" ? "win" : "loss";
  return h(
    "button.entry." + cls,
    { type: "button", onclick: () => onTap(e) },
    h("span.e-date", null, formatDate(e.date)),
    h("span.e-name", null, opponentLabel(e.opponent), e.src === "phone" ? h("small.tag", null, "Handy") : null),
    h("span.e-score", null, listScore(e))
  );
}

function viewHistory(filter) {
  let deleting = false;
  const listEl = h("div.entries");
  const actions = h("div.actions");
  const line = syncLine();
  const tabs = h(
    "div.tabs",
    null,
    FILTER_ORDER.map((f) =>
      h("button.tab" + (f === filter ? ".active" : ""), { type: "button", onclick: () => replace("#history/" + f) }, FILTER_LABELS[f])
    )
  );
  const title = h("h1", null, "Matches");
  app.append(
    h("header.bar", null, btn("‹", "icon", () => back("#home"), { "aria-label": "Zurück" }), title, h("span.icon-space")),
    h("main.history", null, tabs, actions, listEl, line.el)
  );

  function confirmDelete(e) {
    const label = formatDate(e.date) + "  " + opponentLabel(e.opponent) + "  " + listScore(e);
    modal(
      h("h2.red-text", null, "Match löschen?"),
      h("p", null, label),
      h(
        "p.dim",
        null,
        isConfigured()
          ? "Wird am Handy und im Google Sheet gelöscht. Auf der Uhr bleibt es gespeichert (bei „Alle senden“ kommt es wieder)."
          : "Wird am Handy endgültig gelöscht."
      ),
      btn("Ja, löschen", "opp", () => {
        store.deleteMatch(e.id);
        closeModal();
        toast("Gelöscht");
        render();
        autoSync(render);
      }),
      btn("Abbrechen", "slot", closeModal)
    );
  }

  function render() {
    const list = filterEntries(store.allEntries(), filter);
    title.textContent = deleting ? "Löschen" : "Matches";
    title.className = deleting ? "red-text" : "";
    actions.replaceChildren();
    if (deleting) {
      actions.append(h("p.dim.center", null, "Match antippen zum Löschen"), btn("Fertig", "skip", () => ((deleting = false), render())));
    } else {
      actions.append(
        h(
          "div.row",
          null,
          list.length ? btn("Summe (" + list.length + ")", "me", () => go("#stats/sum/" + filter)) : null,
          list.length ? btn("Löschen", "undo", () => ((deleting = true), render())) : null,
          isConfigured() ? btn("Sync", "slot", () => sync().then(render)) : null
        )
      );
    }
    listEl.replaceChildren();
    if (!list.length) listEl.append(h("p.empty", null, "Keine Matches"));
    else list.forEach((e) => listEl.append(entryRow(e, deleting ? confirmDelete : (x) => go("#stats/id/" + x.id))));
    line.update();
  }

  render();
  const off = onSyncChange(() => {
    line.update();
    if (!isSyncing()) render();
  });
  autoSync();
  return off;
}

// ---------- settings ----------

function viewSettings() {
  const st = store.loadSettings();
  const url = h("input.input", { type: "url", placeholder: "https://script.google.com/macros/s/…/exec", value: st.url, autocomplete: "off" });
  const token = h("input.input", { type: "password", placeholder: "Geheimes Wort aus Code.gs", value: st.token, autocomplete: "off" });
  const show = h("input", { type: "checkbox", id: "showtoken" });
  show.addEventListener("change", () => (token.type = show.checked ? "text" : "password"));
  const line = syncLine();
  const off = onSyncChange(line.update);

  const save = () => {
    store.saveSettings({ url: url.value, token: token.value });
    if (!url.value.trim()) {
      toast("Gespeichert (ohne Sheet)");
      line.update();
      return;
    }
    toast("Gespeichert");
    sync().then((info) => toast(info.ok ? "Sync ok" : "Sync fehlgeschlagen"));
  };

  app.append(
    header("Einstellungen", "#home"),
    h(
      "main.list.settings",
      null,
      h("h2", null, "Google Sheet"),
      h(
        "p.dim",
        null,
        "Dieselbe Web-App-URL und dasselbe Token wie in der Zepp App. Die App liest dann alle Matches aus dem Sheet (auch die von der Uhr) und schreibt am Handy getrackte Matches dorthin."
      ),
      h("label", null, "Script-URL", url),
      h("label", null, "Token", token),
      h("label.check", { for: "showtoken" }, show, "Token anzeigen"),
      btn("Speichern & synchronisieren", "skip", save),
      line.el,
      h(
        "p.dim.small",
        null,
        "Daten bleiben auf diesem Handy (Browser-Speicher) und in deinem Sheet. Am Handy getrackte Matches werden nach Matchende automatisch gesendet; ohne Internet beim nächsten Öffnen."
      )
    )
  );
  return off;
}

// ---------- start ----------

window.addEventListener("online", () => autoSync());

if (!native && "serviceWorker" in navigator && location.protocol === "https:") {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}

if (!location.hash) history.replaceState({ n: 0 }, "", "#home");
route();
