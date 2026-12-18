/* @plugin
{
  "id": "jp.flick.gboard",
  "name": "Japanese Flick Keyboard",
  "version": "1.2.1",
  "description": "Gboard風の12キー・フリック入力キーボード。変換候補、小゛゜キー、カタカナモードに対応しています。",
  "icon": "あ",
  "permissions": ["read_text"],
  "config": [
    { "id": "lang", "title": "日本語レイアウトの言語ID", "type": "text", "default": "ja",
      "description": "このIDの言語に切り替えると、フリックキーボードが自動で有効になります。「診断」ボタンで日本語レイアウトのIDを確認できます。" },
    { "id": "autoActivate", "title": "日本語に切り替えたら自動で有効にする", "type": "toggle", "default": true },
    { "id": "katakana", "title": "カタカナモード", "type": "toggle", "default": false },
    { "id": "threshold", "title": "フリックの距離 (dp)", "type": "slider", "min": 8, "max": 40, "step": 1, "default": 18 },
    { "id": "popup", "title": "フリックのポップアップを表示", "type": "toggle", "default": true },
    { "id": "haptic", "title": "触覚フィードバック（バイブレーション）", "type": "toggle", "default": true },
    { "id": "suggestions", "title": "キーボードの日本語辞書を変換候補に使う", "type": "toggle", "default": true },
    { "id": "fullwidthSpace", "title": "入力中でないときは全角スペース（　）を入力する", "type": "toggle", "default": false },
    { "id": "toolbarHeight", "title": "ツールバーの高さ (dp)", "type": "slider", "min": 0, "max": 120, "step": 1, "default": 0,
      "description": "0 = 自動検出。フリックキーボードがまだツールバーに重なる場合だけ、この値を大きくしてください。" },
    { "id": "textDy", "title": "文字の縦位置の調整 (dp)", "type": "slider", "min": -30, "max": 30, "step": 1, "default": 0,
      "description": "キーやポップアップの文字が高すぎる・低すぎるときだけ調整してください。" },
    { "id": "debug", "title": "デバッグログ", "type": "toggle", "default": false }
  ]
}
*/

// =====================================================================
//  Japanese Flick Keyboard for Expressive Keyboard
//
//  The flick pad is drawn with kb.overlay() and touches are read with
//  kb.captureTouches() plus the "touch" event (documented API). It does not
//  depend on kb.setLayout() or the "pointer" event, and each gesture types
//  exactly ONE character.
//
//  The pad only covers the key area: its bounds are measured from the
//  keyboard's own keys (kb.keys()), so the toolbar / suggestion strip on
//  top stays visible.
// =====================================================================

// ---------- tables --------------------------------------------------
// order: [tap, left, up, right, down]
var FLICK = {
  a:     ["あ", "い", "う", "え", "お"],
  ka:    ["か", "き", "く", "け", "こ"],
  sa:    ["さ", "し", "す", "せ", "そ"],
  ta:    ["た", "ち", "つ", "て", "と"],
  na:    ["な", "に", "ぬ", "ね", "の"],
  ha:    ["は", "ひ", "ふ", "へ", "ほ"],
  ma:    ["ま", "み", "む", "め", "も"],
  ya:    ["や", "（", "ゆ", "）", "よ"],
  ra:    ["ら", "り", "る", "れ", "ろ"],
  wa:    ["わ", "を", "ん", "ー", "〜"],
  punct: ["、", "。", "？", "！", "…"]
};
var LABEL = {
  a: "あ", ka: "か", sa: "さ", ta: "た", na: "な", ha: "は",
  ma: "ま", ya: "や", ra: "ら", wa: "わ", punct: "、。?!"
};
// Punctuation never becomes part of the reading: it confirms the current
// composition and is inserted directly.
var PUNCT = "、。？！…（）〜";
// Offset of each direction in the popup cross: tap, left, up, right, down
var DIRS = [[0, 0], [-1, 0], [0, -1], [1, 0], [0, 1]];

// ---------- hiragana <-> katakana ----------------------------------
function toKata(s) {
  var out = "";
  for (var i = 0; i < s.length; i++) {
    var code = s.charCodeAt(i);
    if ((code >= 0x3041 && code <= 0x3096) || code === 0x309D || code === 0x309E) {
      out += String.fromCharCode(code + 0x60);
    } else {
      out += s.charAt(i);
    }
  }
  return out;
}

// ---------- cycle of the 小゛゜ key (dakuten / handakuten / small kana) ----
var RING_MAP = {};
(function () {
  var hira = [
    "あぁ", "いぃ", "うぅゔ", "えぇ", "おぉ",
    "かが", "きぎ", "くぐ", "けげ", "こご",
    "さざ", "しじ", "すず", "せぜ", "そぞ",
    "ただ", "ちぢ", "つっづ", "てで", "とど",
    "はばぱ", "ひびぴ", "ふぶぷ", "へべぺ", "ほぼぽ",
    "やゃ", "ゆゅ", "よょ", "わゎ"
  ];
  function addRing(ring) {
    for (var j = 0; j < ring.length; j++) RING_MAP[ring.charAt(j)] = ring;
  }
  for (var i = 0; i < hira.length; i++) { addRing(hira[i]); addRing(toKata(hira[i])); }
})();
function nextInRing(ch) {
  var ring = RING_MAP[ch];
  if (!ring) return null;
  return ring.charAt((ring.indexOf(ch) + 1) % ring.length);
}

// ---------- helpers -------------------------------------------------
function cfg(id, def) {
  var v;
  try { v = kb.config(id); } catch (e) { v = undefined; }
  return (v === undefined || v === null || v === "") ? def : v;
}
function now() { return new Date().getTime(); }
function dbg() {
  if (cfg("debug", false)) console.log(Array.prototype.join.call(arguments, " "));
}
function disp(s) { return cfg("katakana", false) ? toKata(s) : s; }
function tick(kind) { if (cfg("haptic", true)) { try { kb.haptic(kind); } catch (e) {} } }
function langCode(e) {
  if (typeof e === "string") return e;
  if (e && typeof e === "object") return e.id || e.code || e.language || "";
  return "";
}

// ---------- state ---------------------------------------------------
var LANG = String(cfg("lang", "ja"));
var fieldInfo = {};
var wanted = false;      // the user (or the language) wants the flick pad
var panelOpen = false;   // another panel (emoji, plugins...) is open
var padOn = false;       // the flick pad is actually active right now
var gesture = null;      // touch currently in progress
var geom = null;         // key area { x, y, w, h } in dp, below the toolbar
var repTimeout = null;   // backspace auto-repeat timers
var repInterval = null;
var pollTimer = null;    // slow re-measure of the key area while the pad is on
var settleTimers = [];   // short re-checks right after the pad (re)appears
var leaks = 0;           // real key presses that got through (capture was lost)
var state = { buf: "", cands: [], sel: 0, lastOp: 0 };

// ---------- composition and candidates -----------------------------
function predict(word) {
  var out = [];
  if (!cfg("suggestions", true)) return out;
  try {
    var res = kb.dictionary.predict(word, "", LANG);
    if (res && res.length) {
      for (var i = 0; i < res.length; i++) {
        var item = res[i];
        var w = (typeof item === "string") ? item : (item && (item.word || item.text));
        if (w) out.push(String(w));
      }
    }
  } catch (e) { dbg("predict failed:", e); }
  return out;
}

function buildCands() {
  var shown = disp(state.buf);
  var alt = cfg("katakana", false) ? state.buf : toKata(state.buf);
  var list = [shown];
  var preds = predict(state.buf);
  for (var i = 0; i < preds.length; i++) {
    if (list.indexOf(preds[i]) < 0) list.push(preds[i]);
  }
  if (list.indexOf(alt) < 0) list.push(alt);
  state.cands = list.slice(0, 12);
}

function resetState() {
  var had = !!state.buf || state.cands.length > 0;
  state.buf = "";
  state.cands = [];
  state.sel = 0;
  if (had) { try { kb.setSuggestions([]); } catch (e) {} }
}

function commitComposing() {
  if (!state.buf) return;
  state.lastOp = now();
  kb.finishComposing();
  resetState();
}

function onPick(word) {
  if (!state.buf) return;
  state.lastOp = now();
  kb.setComposing(word);
  kb.finishComposing();
  resetState();
  drawPad();
}

function refreshComposing(recompute) {
  if (!state.buf) { resetState(); return; }
  if (recompute) buildCands();
  if (state.sel >= state.cands.length) state.sel = 0;
  state.lastOp = now();
  kb.setComposing(state.cands[state.sel]);
  kb.setSuggestions(state.cands, onPick);
  state.lastOp = now();
}

function inputKana(ch) {
  // Password fields: no composition, type the character directly
  if (fieldInfo && fieldInfo.password) { kb.commit(disp(ch)); return; }
  // A candidate was selected with space: confirm it and keep typing
  if (state.buf && state.sel > 0) commitComposing();
  state.buf += ch;
  state.sel = 0;
  refreshComposing(true);
}

function inputPunct(p) {
  if (state.buf) commitComposing();
  kb.commit(p);
}

function handleChar(ch) {
  if (PUNCT.indexOf(ch) >= 0) inputPunct(ch); else inputKana(ch);
}

function cycleDakuten() {
  if (state.buf) {
    var lastCh = state.buf.charAt(state.buf.length - 1);
    var nextCh = nextInRing(lastCh);
    if (!nextCh) return;
    state.buf = state.buf.slice(0, -1) + nextCh;
    state.sel = 0;
    refreshComposing(true);
  } else {
    // Nothing composing: modify the character before the cursor
    var before = "";
    try { before = kb.textBefore(1); } catch (e) {}
    if (!before) return;
    var replacement = nextInRing(before);
    if (replacement) kb.replaceBefore(1, replacement);
  }
}

function doSpace() {
  if (state.buf) {
    // Next candidate (conversion)
    state.sel = (state.sel + 1) % state.cands.length;
    refreshComposing(false);
    return;
  }
  if (cfg("fullwidthSpace", false)) kb.commit("　"); else kb.key("space");
}

function doEnter() {
  if (state.buf) { commitComposing(); return; }
  kb.key("enter");
}

function doBackspace() {
  if (!state.buf) { kb.key("backspace"); return; }
  if (state.sel > 0) {
    // Undo the conversion and go back to the reading
    state.sel = 0;
    refreshComposing(false);
    return;
  }
  state.buf = state.buf.slice(0, -1);
  if (!state.buf) {
    state.lastOp = now();
    kb.setComposing("");
    kb.finishComposing();
    resetState();
  } else {
    refreshComposing(true);
  }
}

// ---------- pad grid ------------------------------------------------
function kanaCell(id) { return { t: "kana", id: id }; }
// label: text shown on the key; icon: vector icon name (used instead of text)
function fnCell(fn, label, icon) { return { t: "fn", fn: fn, label: label, icon: icon }; }

// 4 rows x 5 columns: narrow side column, three kana columns, narrow side column
var COLW = [0.85, 1.1, 1.1, 1.1, 0.85];
var PAD = [
  [fnCell("abc", "ABC"),             kanaCell("a"),  kanaCell("ka"), kanaCell("sa"), fnCell("bs", "", "backspace")],
  [fnCell("left", "", "left"),       kanaCell("ta"), kanaCell("na"), kanaCell("ha"), fnCell("right", "", "right")],
  [fnCell("globe", "", "globe"),     kanaCell("ma"), kanaCell("ya"), kanaCell("ra"), fnCell("space", "空白")],
  [fnCell("emoji", "", "emoji"),     fnCell("daku", "小゛゜"), kanaCell("wa"), kanaCell("punct"), fnCell("enter", "", "enter")]
];
var OFFS = [];
var COLSUM = 0;
(function () {
  for (var i = 0; i < COLW.length; i++) { OFFS.push(COLSUM); COLSUM += COLW[i]; }
})();

// Measure the key area from the keyboard's own keys, so the pad never covers
// the toolbar / suggestion strip. The "toolbarHeight" setting can override the
// top edge manually. Returns true when the measured area changed. If the
// keyboard is not laid out yet, the previous measurement is kept.
function updateGeom() {
  var size = { width: 0, height: 0 };
  try { size = kb.keyboardSize() || size; } catch (e) {}
  var list = [];
  try { list = kb.keys() || []; } catch (e2) { list = []; }

  var found = false;
  var minX = 0, minY = 0, maxX = 0, maxY = 0;
  for (var i = 0; i < list.length; i++) {
    var key = list[i];
    if (!key || !isFinite(key.x) || !isFinite(key.y) || !isFinite(key.w) || !isFinite(key.h)) continue;
    if (!found) {
      minX = key.x; minY = key.y; maxX = key.x + key.w; maxY = key.y + key.h;
      found = true;
    } else {
      if (key.x < minX) minX = key.x;
      if (key.y < minY) minY = key.y;
      if (key.x + key.w > maxX) maxX = key.x + key.w;
      if (key.y + key.h > maxY) maxY = key.y + key.h;
    }
  }

  var area = null;
  if (found && maxX > minX && maxY > minY) {
    area = { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
  } else if (!geom && size.width > 0 && size.height > 0) {
    area = { x: 0, y: 0, w: size.width, h: size.height };   // last resort
  }
  if (area === null) return false;

  var manualTop = Number(cfg("toolbarHeight", 0));
  if (manualTop > 0 && manualTop < area.y + area.h - 40) {
    area = { x: area.x, y: manualTop, w: area.w, h: area.y + area.h - manualTop };
  }
  if (area.w < 40 || area.h < 80) return false;              // not a real layout yet

  var changed = !geom ||
    Math.abs(geom.x - area.x) > 0.5 || Math.abs(geom.y - area.y) > 0.5 ||
    Math.abs(geom.w - area.w) > 0.5 || Math.abs(geom.h - area.h) > 0.5;
  geom = area;
  if (changed) dbg("geom", geom.x, geom.y, geom.w, geom.h, "keys:", list.length);
  return changed;
}

function cellRect(row, col) {
  var rowH = geom.h / PAD.length;
  return {
    x: geom.x + geom.w * OFFS[col] / COLSUM,
    y: geom.y + row * rowH,
    w: geom.w * COLW[col] / COLSUM,
    h: rowH
  };
}

function hitCell(x, y) {
  if (!geom) updateGeom();
  if (!geom) return null;
  var rowH = geom.h / PAD.length;
  var row = Math.floor((y - geom.y) / rowH);
  if (row < 0 || row >= PAD.length) return null;
  if (x < geom.x || x >= geom.x + geom.w) return null;
  var u = (x - geom.x) / geom.w * COLSUM;
  for (var ci = 0; ci < COLW.length; ci++) {
    if (u >= OFFS[ci] && u < OFFS[ci] + COLW[ci]) {
      return { row: row, col: ci, cell: PAD[row][ci], rect: cellRect(row, ci) };
    }
  }
  return null;
}

function cellLabel(cell) {
  if (cell.t === "kana") return cell.id === "punct" ? LABEL.punct : disp(LABEL[cell.id]);
  if (cell.fn === "space") return state.buf ? "変換" : "空白";
  if (cell.fn === "enter") return state.buf ? "確定" : "";
  return cell.label;
}

// ---------- vector icons --------------------------------------------
// Overlay elements have no "@icon" support, so the icons are drawn with
// circles, lines and paths in the key's text colour.
function iconItems(name, cx, cy, color) {
  var r = 9.5;
  var lw = 2;
  var out = [];
  var i, a;

  if (name === "globe") {
    out.push({ type: "circle", x: cx - r, y: cy - r, r: r, color: color, stroke: lw });
    out.push({ type: "circle", x: cx - r * 0.45, y: cy - r, w: r * 0.9, h: r * 2, color: color, stroke: lw });
    out.push({ type: "line", points: [[cx - r, cy], [cx + r, cy]], color: color, width: lw });
  } else if (name === "emoji") {
    out.push({ type: "circle", x: cx - r, y: cy - r, r: r, color: color, stroke: lw });
    out.push({ type: "circle", x: cx - r * 0.36 - 1.5, y: cy - r * 0.25 - 1.5, r: 1.5, color: color });
    out.push({ type: "circle", x: cx + r * 0.36 - 1.5, y: cy - r * 0.25 - 1.5, r: 1.5, color: color });
    var smile = [];
    for (i = 0; i <= 6; i++) {
      a = (25 + i * 21.67) * Math.PI / 180;
      smile.push([cx + r * 0.55 * Math.cos(a), cy + r * 0.55 * Math.sin(a)]);
    }
    out.push({ type: "path", points: smile, color: color, width: lw });
  } else if (name === "backspace") {
    out.push({
      type: "path", closed: true, color: color, width: lw,
      points: [[cx - r, cy], [cx - r * 0.35, cy - r * 0.75], [cx + r, cy - r * 0.75],
               [cx + r, cy + r * 0.75], [cx - r * 0.35, cy + r * 0.75]]
    });
    var bx = cx + r * 0.3;
    out.push({ type: "line", points: [[bx - r * 0.3, cy - r * 0.3], [bx + r * 0.3, cy + r * 0.3]], color: color, width: lw });
    out.push({ type: "line", points: [[bx - r * 0.3, cy + r * 0.3], [bx + r * 0.3, cy - r * 0.3]], color: color, width: lw });
  } else if (name === "left") {
    out.push({ type: "path", points: [[cx + r * 0.4, cy - r], [cx - r * 0.5, cy], [cx + r * 0.4, cy + r]], color: color, width: lw + 0.6 });
  } else if (name === "right") {
    out.push({ type: "path", points: [[cx - r * 0.4, cy - r], [cx + r * 0.5, cy], [cx - r * 0.4, cy + r]], color: color, width: lw + 0.6 });
  } else if (name === "enter") {
    out.push({ type: "path", points: [[cx + r, cy - r * 0.8], [cx + r, cy + r * 0.2], [cx - r * 0.8, cy + r * 0.2]], color: color, width: lw });
    out.push({ type: "path", points: [[cx - r * 0.2, cy - r * 0.5], [cx - r * 0.8, cy + r * 0.2], [cx - r * 0.2, cy + r * 0.9]], color: color, width: lw });
  }
  return out;
}

// ---------- drawing -------------------------------------------------
function drawPad() {
  if (!padOn) return;
  if (!geom) updateGeom();
  if (!geom) return;
  var colors = kb.colors() || {};
  var textDy = Number(cfg("textDy", 0));
  var items = [];

  // Opaque background only over the key area (the toolbar stays untouched)
  items.push({ type: "rect", x: geom.x, y: geom.y, w: geom.w, h: geom.h, color: colors.background || "#FFFFFF" });

  for (var r = 0; r < PAD.length; r++) {
    for (var q = 0; q < COLW.length; q++) {
      var cell = PAD[r][q];
      var rc = cellRect(r, q);
      var isKana = cell.t === "kana";
      var pressed = !!gesture && gesture.row === r && gesture.col === q;
      var bg = pressed ? (colors.accent || "#6750A4") : (isKana ? (colors.key || "#FFFFFF") : (colors.func || "#E7E0EC"));
      var fg = pressed ? (colors.accentText || "#FFFFFF") : (isKana ? (colors.keyText || "#1D1B20") : (colors.funcText || "#1D1B20"));
      var label = cellLabel(cell);
      var fontSize = isKana ? (label.length > 2 ? 15 : 24) : (label.length > 2 ? 15 : 20);
      var cxm = rc.x + rc.w / 2;
      var cym = rc.y + rc.h / 2;

      items.push({ type: "rect", x: rc.x + 3, y: rc.y + 3, w: rc.w - 6, h: rc.h - 6, radius: 12, color: bg });

      if (label) {
        items.push({ type: "text", x: cxm, y: cym + textDy, text: label, size: fontSize, center: true, color: fg });
      } else if (cell.icon) {
        var parts = iconItems(cell.icon, cxm, cym, fg);
        for (var p = 0; p < parts.length; p++) items.push(parts[p]);
      }
    }
  }

  if (gesture && gesture.cell.t === "kana" && cfg("popup", true)) {
    var k = gesture.rect;
    var side = Math.min(k.w, k.h) * 0.92;
    var half = side / 2;
    var step = side + 4;
    // Keep the whole cross inside the key area (never over the toolbar)
    var loX = geom.x + step + half, hiX = geom.x + geom.w - step - half;
    var loY = geom.y + step + half, hiY = geom.y + geom.h - step - half;
    var kcx = k.x + k.w / 2;
    var kcy = k.y + k.h / 2;
    var cx = (loX > hiX) ? geom.x + geom.w / 2 : Math.max(loX, Math.min(hiX, kcx));
    var cy = (loY > hiY) ? geom.y + geom.h / 2 : Math.max(loY, Math.min(hiY, kcy));
    var table = FLICK[gesture.cell.id];
    for (var d = 0; d < 5; d++) {
      var px = cx + DIRS[d][0] * step;
      var py = cy + DIRS[d][1] * step;
      var on = (d === gesture.dir);
      items.push({
        type: "rect", x: px - half, y: py - half, w: side, h: side, radius: 12,
        color: on ? (colors.accent || "#6750A4") : (colors.func || "#E7E0EC"), alpha: 0.97
      });
      items.push({
        type: "text", x: px, y: py + textDy, text: disp(table[d]), size: side * 0.5, center: true, bold: on,
        color: on ? (colors.accentText || "#FFFFFF") : (colors.funcText || "#1D1B20")
      });
    }
  }

  kb.overlay(items);
}

// ---------- turning the pad on / off -------------------------------
function stopRepeat() {
  if (repTimeout !== null) { clearTimeout(repTimeout); repTimeout = null; }
  if (repInterval !== null) { clearInterval(repInterval); repInterval = null; }
}

function startRepeat() {
  stopRepeat();
  repTimeout = setTimeout(function () {
    repTimeout = null;
    repInterval = setInterval(function () {
      var had = !!state.buf;
      doBackspace();
      if (had !== !!state.buf) drawPad();
    }, 70);
  }, 400);
}

// (Re)arm the touch capture. It is idempotent, and it is called again after
// every event that can rebuild the keyboard view, because the capture layer can
// be dropped when the layout changes or the keyboard is shown again.
function assertCapture() {
  try { kb.captureTouches(true); } catch (err) { console.log("captureTouches failed: " + err); }
}

// Re-arm the capture, re-measure the key area and redraw.
function refreshPad() {
  if (!padOn || gesture) return;
  assertCapture();
  updateGeom();
  drawPad();
}

function clearSettle() {
  for (var i = 0; i < settleTimers.length; i++) clearTimeout(settleTimers[i]);
  settleTimers = [];
}

// The keyboard animates and re-lays out right after it appears or changes
// language, so check again a few times while it settles.
function scheduleSettle() {
  clearSettle();
  var delays = [120, 350, 800, 1600];
  for (var i = 0; i < delays.length; i++) {
    settleTimers.push(setTimeout(refreshPad, delays[i]));
  }
}

function startPoll() {
  if (pollTimer !== null) return;
  pollTimer = setInterval(function () {
    if (!padOn || gesture) return;
    if (updateGeom()) drawPad();
  }, 700);
}

function stopPoll() {
  if (pollTimer !== null) { clearInterval(pollTimer); pollTimer = null; }
}

function sync() {
  try {
    var should = wanted && !panelOpen;
    if (should && !padOn) {
      padOn = true;
      startPoll();
    } else if (!should && padOn) {
      padOn = false;
      gesture = null;
      stopRepeat();
      stopPoll();
      clearSettle();
      kb.captureTouches(false);
      kb.clearOverlay();
      return;
    }
    if (padOn) {
      refreshPad();
      scheduleSettle();
    }
  } catch (err) {
    console.log("sync failed: " + err);
  }
}

// ---------- gestures ------------------------------------------------
function dirFrom(dx, dy) {
  var limit = Number(cfg("threshold", 18));
  if (dx * dx + dy * dy < limit * limit) return 0;
  if (Math.abs(dx) > Math.abs(dy)) return dx < 0 ? 1 : 3;
  return dy < 0 ? 2 : 4;
}

function runFn(name) {
  if (name === "bs") doBackspace();
  else if (name === "space") doSpace();
  else if (name === "enter") doEnter();
  else if (name === "daku") cycleDakuten();
  else if (name === "left") { commitComposing(); kb.key("left"); }
  else if (name === "right") { commitComposing(); kb.key("right"); }
  else if (name === "globe") { commitComposing(); kb.key("language"); }
  else if (name === "emoji") { commitComposing(); kb.openPanel("emoji"); }
  else if (name === "abc") { commitComposing(); wanted = false; sync(); }
}

kb.on("touch", function (e) {
  if (!padOn) return;

  if (e.type === "cancel") {
    // The user tapped the system ✕ in the corner: touches are already released
    commitComposing();
    gesture = null;
    stopRepeat();
    stopPoll();
    clearSettle();
    padOn = false;
    wanted = false;
    try { kb.clearOverlay(); } catch (err) {}
    return;
  }

  if (e.type === "down") {
    if (gesture && now() - gesture.t < 3000) return;     // second finger: ignore
    var hit = hitCell(e.x, e.y);
    dbg("down", e.x, e.y, hit ? (hit.cell.id || hit.cell.fn) : "-");
    if (!hit) { gesture = null; return; }
    gesture = { row: hit.row, col: hit.col, cell: hit.cell, rect: hit.rect,
                sx: e.x, sy: e.y, pointer: e.pointer, dir: 0, t: now(), repeated: false };
    tick("tick");
    if (hit.cell.t === "fn" && hit.cell.fn === "bs") {
      // Backspace acts on touch-down and repeats while held
      gesture.repeated = true;
      doBackspace();
      startRepeat();
    }
    drawPad();
    return;
  }

  if (!gesture || e.pointer !== gesture.pointer) return;

  if (e.type === "move") {
    if (gesture.cell.t !== "kana") return;
    var newDir = dirFrom(e.x - gesture.sx, e.y - gesture.sy);
    if (newDir !== gesture.dir) {
      gesture.dir = newDir;
      tick("tick");
      drawPad();
    }
    return;
  }

  if (e.type === "up") {
    var done = gesture;
    gesture = null;
    stopRepeat();
    if (done.cell.t === "kana") {
      var typed = FLICK[done.cell.id][done.dir];
      dbg("up dir", done.dir, "->", typed);
      handleChar(typed);
      tick("click");
    } else if (!done.repeated) {
      // Function keys fire only if the finger is released on the same key
      var endHit = hitCell(e.x, e.y);
      if (endHit && endHit.row === done.row && endHit.col === done.col) {
        runFn(done.cell.fn);
        tick("click");
      }
    }
    drawPad();
  }
});

// ---------- keyboard events ----------------------------------------
// While the pad is on, no real key should ever be pressed. If one gets through,
// the capture layer was lost: cancel the stray letter and re-arm the capture.
kb.on("key", function () {
  if (!padOn) return;
  leaks++;
  dbg("stray key press cancelled, re-arming capture");
  assertCapture();
  updateGeom();
  drawPad();
  return false;
});

// The user moved the cursor elsewhere: the system already committed the text
kb.on("selection", function () {
  if (!state.buf) return;
  if (now() - state.lastOp < 300) return;     // echo of our own edits
  resetState();
  drawPad();
});

kb.on("start", function (f) {
  fieldInfo = f || {};
  resetState();
  gesture = null;
  stopRepeat();
  sync();
});

kb.on("finish", function () { resetState(); gesture = null; stopRepeat(); });
kb.on("hide", function () { gesture = null; stopRepeat(); });
kb.on("show", function () { sync(); });
kb.on("device", function () { sync(); });

kb.on("panel", function (id) {
  panelOpen = (id !== "keyboard");
  if (panelOpen && state.buf) commitComposing();
  sync();
});

kb.on("language", function (e) {
  if (state.buf) commitComposing();
  wanted = cfg("autoActivate", true) && (langCode(e) === LANG);
  sync();
});

kb.on("option", function (e) {
  if (!e) return;
  if (e.id === "lang") {
    LANG = String(cfg("lang", "ja"));
    var current = "";
    try { current = kb.language(); } catch (err) {}
    wanted = cfg("autoActivate", true) && (current === LANG);
    sync();
  } else if (e.id === "katakana") {
    if (state.buf) refreshComposing(true);
    drawPad();
  } else if (e.id === "toolbarHeight") {
    if (padOn) { updateGeom(); drawPad(); }
  } else if (e.id === "textDy" || e.id === "popup") {
    drawPad();
  }
});

// ---------- buttons -------------------------------------------------
kb.addButton({
  id: "flick", title: "フリック入力 / QWERTY", icon: "あ", toolbar: true,
  onClick: function () {
    if (state.buf) commitComposing();
    wanted = !wanted;
    panelOpen = false;
    if (wanted) { try { kb.closePanel(); } catch (e) {} }
    sync();
  }
});

kb.addButton({
  id: "kata", title: "ひらがな / カタカナ", icon: "ア", toolbar: true,
  onClick: function () {
    var on = !cfg("katakana", false);
    kb.setConfig("katakana", on);
    kb.toast(on ? "カタカナ" : "ひらがな");
    if (state.buf) refreshComposing(true);
    drawPad();
  }
});

kb.addButton({
  id: "diag", title: "診断", icon: "@settings", toolbar: false,
  onClick: function () {
    var langs = "";
    try { langs = JSON.stringify(kb.languages()); } catch (e) {}
    var area = geom ? (Math.round(geom.x) + "," + Math.round(geom.y) + " " + Math.round(geom.w) + "x" + Math.round(geom.h)) : "-";
    kb.toast("current=" + kb.language() + " target=" + LANG + " pad=" + padOn +
             " wanted=" + wanted + " leaks=" + leaks + " area=" + area + " langs=" + langs);
  }
});

// ---------- initialisation -----------------------------------------
try { fieldInfo = kb.field() || {}; } catch (e) { fieldInfo = {}; }
try { wanted = cfg("autoActivate", true) && (kb.language() === LANG); } catch (e) { wanted = false; }
sync(); 