import { BUILTIN_BOARDS, BUILTIN_WORKOUTS, GRIPS, FINGERS, HOLD_ALIASES } from './data.js';
import { HANGTIME_SEED } from './seed.js';
import { update, startUpdates, checkForUpdate, installUpdate } from './update.js';

/* ---------- storage ---------- */
const KEY = 'hellhang.v1';
try { if (!localStorage.getItem(KEY) && localStorage.getItem('edgewise.v1')) localStorage.setItem(KEY, localStorage.getItem('edgewise.v1')); } catch {}
const defaults = () => ({
  workouts: [], boards: [], history: [], logs: [],
  settings: { bodyweight: 70, units: 'kg', prep: 10, voice: false, beeps: true, vibrate: true, activeBoard: 'onsight', theme: 'lavender', endSound: 'three' },
});
let state;
try { state = { ...defaults(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { state = defaults(); }
state.settings = { ...defaults().settings, ...state.settings };
// v0.4: voice is off by default; turn it off once for existing installs.
if (!state.settings.voiceDefaultV4) { state.settings.voice = false; state.settings.voiceDefaultV4 = true; }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); return true; } catch { return false; } };

/* ---------- colour theme ----------
   Colours live in styles.css; index.html applies the saved theme before the first paint. */
const THEMES = { lavender: 'Lavender', mint: 'Mint', peach: 'Peach', sky: 'Sky', night: 'Night' };
function applyTheme() {
  if (!Object.hasOwn(THEMES, state.settings.theme)) state.settings.theme = 'lavender';
  document.documentElement.dataset.palette = state.settings.theme;
  document.querySelector('meta[name="theme-color"]').content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
}
applyTheme();

/* ---------- HangTime import ----------
   Export format (inferred from David's file, GUESSES marked):
   hold = hang seconds; repeat = extra hangs (hangs = repeat + 1); rest = rest between hangs;
   pause = rest before the exercise; exercise 0 = hang, 1 = pull-ups (pullups = count);
   left/right = hold number on the board (see `n` in data.js);
   leftHand/rightHand = fingers NOT used, 1 = thumb ... 5 = pinky (confirmed
   against David's HangTime screenshots); grip 1 = open hand (GUESS). */
function importHangTime(arr) {
  if (!Array.isArray(arr) || !arr.every((w) => Array.isArray(w.exercises))) throw new Error('not a HangTime export');
  const board = getBoard('onsight');
  const byN = (n, side) => board.holds.find((h) => h.n === n && (h.id.endsWith(side) || !/[LR]$/.test(h.id)))?.id || null;
  const fingers = (off) => [2, 3, 4, 5].map((f) => !(off || []).includes(f));
  const seen = {};
  return arr.map((w) => {
    let name = (w.name || 'Imported workout').trim();
    seen[name] = (seen[name] || 0) + 1; if (seen[name] > 1) name += ` (${seen[name]})`;
    const exs = w.exercises.map((e, i) => {
      const note = (e.notes || '').trim();
      const grip = /drag|drad/i.test(note) ? 'Three-finger drag' : /crimp/i.test(note) ? 'Half crimp' : e.grip === 1 ? 'Open hand' : 'Half crimp';
      const pull = e.exercise === 1;
      return {
        name: note || (pull ? `${e.pullups} pull-ups` : `Hang ${i + 1}`), board: 'onsight',
        left: byN(e.left, 'L'), right: byN(e.right, 'R'), grip,
        fingers: fingers(e.leftHand), fingersR: fingers(e.rightHand),
        kind: pull ? 'pullups' : 'hang', pullups: pull ? e.pullups || 5 : 0,
        hang: e.hold, rest: e.rest, reps: pull ? 1 : (e.repeat || 0) + 1, sets: 1, setRest: 0,
        restAfter: w.exercises[i + 1]?.pause ?? 0, weight: e.weight || 0, src: { left: e.left, right: e.right },
      };
    });
    return { id: 'w-' + uid(), name, desc: (w.description || '').trim(), level: ['Easy', 'Easy', 'Normal', 'Hard'][w.level] || 'Normal', imported: 'HangTime', exercises: exs };
  });
}


const uid = () => Math.random().toString(36).slice(2, 10);
const clone = (o) => JSON.parse(JSON.stringify(o));
const allBoards = () => [...BUILTIN_BOARDS, ...state.boards];
const allWorkouts = () => [...state.workouts, ...BUILTIN_WORKOUTS];
const getBoard = (id) => allBoards().find((b) => b.id === id) || BUILTIN_BOARDS[0];
const getWorkout = (id) => allWorkouts().find((w) => w.id === id);
const holdLabel = (boardId, holdId) => getBoard(boardId).holds.find((h) => h.id === holdId)?.label;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (sec) => { sec = Math.max(0, Math.round(sec)); const m = Math.floor(sec / 60), s = sec % 60; return m ? `${m}:${String(s).padStart(2, '0')}` : `${s}`; };
const fmtLong = (sec) => { if (sec < 60) return `${Math.round(sec)} s`; const m = Math.round(sec / 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };
const dayKey = (d) => new Date(d).toISOString().slice(0, 10);

/* ---------- dom helpers ---------- */
const $view = document.getElementById('view');
const $title = document.getElementById('title');
const $back = document.getElementById('backBtn');
$back.onclick = () => history.back();
function setChrome(title, { back = false, tab = null } = {}) {
  $title.textContent = title;
  $back.hidden = !back;
  document.querySelectorAll('.tabbar a').forEach((a) => a.classList.toggle('active', a.dataset.tab === tab));
}
const go = (h) => { location.hash = h; };

/* in-page dialogs (browser alert/confirm are blocked in some embeds) */
function ask(msg, okLabel = 'OK', cancel = true) {
  return new Promise((res) => {
    const d = document.createElement('div'); d.className = 'modal';
    d.innerHTML = `<div class="modal-box"><p></p><div class="row">${cancel ? `<button data-r="0">${cancel === true ? 'Cancel' : cancel}</button>` : ''}<button class="primary" data-r="1"></button></div></div>`;
    d.querySelector('p').textContent = msg; d.querySelector('[data-r="1"]').textContent = okLabel;
    d.onclick = (e) => { const b = e.target.closest('[data-r]'); if (b) { d.remove(); res(b.dataset.r === '1'); } };
    document.body.appendChild(d);
  });
}
const confirm = (m) => ask(m, 'Yes');
const alert = (m) => ask(m, 'OK', false);


/* ---------- workout math ---------- */
function exerciseDuration(e) {
  const set = e.reps * e.hang + Math.max(0, e.reps - 1) * e.rest;
  return e.sets * set + Math.max(0, e.sets - 1) * e.setRest;
}
function workoutDuration(w) {
  return w.exercises.reduce((t, e, i) => t + exerciseDuration(e) + (i < w.exercises.length - 1 ? e.restAfter : 0), 0);
}
function totalHangTime(w) { return w.exercises.reduce((t, e) => t + e.sets * e.reps * e.hang, 0); }

function buildPhases(w, prep) {
  const ph = [];
  if (prep > 0) ph.push({ type: 'prep', dur: prep, ex: 0, set: 1, rep: 1 });
  w.exercises.forEach((e, ei) => {
    for (let s = 1; s <= e.sets; s++) {
      for (let r = 1; r <= e.reps; r++) {
        ph.push({ type: e.kind === 'pullups' ? 'pull' : 'hang', dur: e.hang, ex: ei, set: s, rep: r });
        if (r < e.reps && e.rest > 0) ph.push({ type: 'rest', dur: e.rest, ex: ei, set: s, rep: r });
      }
      if (s < e.sets && e.setRest > 0) ph.push({ type: 'setrest', dur: e.setRest, ex: ei, set: s, rep: e.reps });
    }
    if (ei < w.exercises.length - 1 && e.restAfter > 0) ph.push({ type: 'exrest', dur: e.restAfter, ex: ei + 1, set: 1, rep: 1 });
  });
  return ph;
}

/* ---------- hands ----------
   A left hand seen from the back (as you see it on the board): pinky on the left, thumb on the right.
   The right hand is the same drawing mirrored. Fingers in use are long and white, the others are folded. */
const HAND_W = 134, HAND_H = 190, FINGER_W = 25;
const FINGER_X = [85, 58, 31, 4]; // index, middle, ring, pinky (same order as FINGERS)
const FINGER_TIP = [10, 0, 8, 28];
const FOLDED_TIP = 80;
const usedFingers = (f) => (f && f.some(Boolean) ? f : FINGERS.map(() => true));

function handShape(fingers) {
  const f = usedFingers(fingers);
  const finger = (i) => {
    const y = f[i] ? FINGER_TIP[i] : FOLDED_TIP;
    return `<rect class="${f[i] ? 'finger' : 'folded'}" x="${FINGER_X[i]}" y="${y}" width="${FINGER_W}" height="${122 - y}" rx="12"/>`;
  };
  const shapes = `<path class="palm" d="M108 118 C112 100 131 98 131 114 C131 134 122 150 104 166 Z"/>${f.map((_, i) => finger(i)).join('')}
    <path class="palm" d="M4 108 H110 V146 Q110 160 98 170 L92 188 H26 L20 172 Q4 160 4 144 Z"/>`;
  // Outline first, then the fills on top, so the hand reads as one shape.
  return `<g class="hand-line">${shapes}</g><g class="hand-fill">${shapes}</g>`;
}
const handTransform = (side, x, y, k) => (side === 'left' ? `translate(${x} ${y}) scale(${k})` : `translate(${x + HAND_W * k} ${y}) scale(${-k} ${k})`);

// `pick` (exercise index and list name) adds a tap area over each finger.
function handSVG(side, fingers, pick) {
  const taps = FINGER_X.map((x, i) => `<rect class="tap" data-finger="${pick}:${i}" x="${x - 1}" y="-4" width="${FINGER_W + 2}" height="126"/>`).join('');
  return `<svg class="hand" viewBox="-4 -4 ${HAND_W + 8} ${HAND_H + 8}" role="img" aria-label="${side === 'left' ? 'Left' : 'Right'} hand: ${fingersText(fingers)}"><g transform="${handTransform(side, 0, 0, 1)}">${handShape(fingers)}${taps}</g></svg>`;
}

// Put each hand under its hold, with the middle of the fingers in use on the middle of the hold.
function placeHands(board, { left, right, fingers, fingersR }) {
  const place = (side, holdId, fs, k) => {
    const h = board.holds.find((x) => x.id === holdId); if (!h) return null;
    const used = usedFingers(fs).map((on, i) => (on ? i : -1)).filter((i) => i >= 0);
    const mid = (Math.min(...used.map((i) => FINGER_X[i])) + Math.max(...used.map((i) => FINGER_X[i])) + FINGER_W) / 2;
    const share = left === right ? (side === 'left' ? 0.25 : 0.75) : 0.5; // both hands on one hold
    const x = h.x + h.w * share - k * (side === 'left' ? mid : HAND_W - mid);
    const y = h.y + Math.max(4, h.h / 2 - 16) - k * Math.min(...used.map((i) => FINGER_TIP[i]));
    return { side, fingers: fs, x, y, k };
  };
  const both = (k) => [place('left', left, fingers, k), place('right', right, fingersR || fingers, k)];
  let k = 1.2, [l, r] = both(k);
  const overlap = () => {
    if (!l || !r || Math.abs(l.y - r.y) > HAND_H * k) return 0;
    return Math.min(l.x, r.x) + HAND_W * k + 4 - Math.max(l.x, r.x);
  };
  while (overlap() > 0 && k > 0.9) { k = +(k - 0.05).toFixed(2); [l, r] = both(k); }
  const o = overlap();
  if (o > 0) { const d = l.x <= r.x ? 1 : -1; l.x -= d * o / 2; r.x += d * o / 2; }
  return [l, r].filter(Boolean);
}

/* ---------- board svg ---------- */
// The board for one exercise: only the holds in use stand out, with the hands on them.
function exerciseBoard(e) {
  const side = (name, hold, f) => (hold ? `${name} hand on ${holdLabel(e.board, hold) || 'a hold'}, ${fingersText(f)}` : '');
  const label = [side('Left', e.left, e.fingers), side('Right', e.right, e.fingersR || e.fingers)].filter(Boolean).join('. ');
  const board = getBoard(e.board);
  return boardSVG(board, { left: e.left, right: e.right, hands: placeHands(board, e), cls: 'board in-use', label });
}
// The user's own photo wins over the one shipped with the board.
const boardPhoto = (board) => state.photos?.[board.id] || board.photo;
function boardSVG(board, { left = null, right = null, onPick = false, cls = 'board', nums = false, hands = [], label = '' } = {}) {
  const maxY = Math.max(...board.holds.map((h) => h.y + h.h)) + 30;
  const viewH = Math.ceil(Math.max(maxY, ...hands.map((h) => h.y + HAND_H * h.k + 4)));
  const holds = board.holds.map((h) => {
    if (h.hidden) return '';
    let sel = '';
    if (h.id === left && h.id === right) sel = 'sel-b'; else if (h.id === left) sel = 'sel-l'; else if (h.id === right) sel = 'sel-r';
    const rx = h.type === 'jug' ? 18 : h.type === 'sloper' ? 30 : h.type === 'pocket' ? 16 : 6;
    return `<g data-hold="${esc(h.id)}"><rect class="hold ${sel}" x="${h.x}" y="${h.y}" width="${h.w}" height="${h.h}" rx="${rx}"/>
      <text x="${h.x + h.w / 2}" y="${h.y + h.h / 2}">${nums && h.n != null ? h.n : esc(h.w < 70 && h.depth ? h.depth : h.label)}</text></g>`;
  }).join('');
  const ph = boardPhoto(board);
  const bg = ph
    ? `<image href="${ph.data}" x="${ph.x}" y="${ph.y}" width="${ph.w}" height="${ph.h}" preserveAspectRatio="none"/>`
    : `<rect class="wood" x="10" y="10" width="980" height="${maxY - 20}" rx="22"/>`;
  return `<svg class="${cls}${ph ? ' photo' : ''}" viewBox="0 0 1000 ${viewH}" ${onPick ? 'data-pick="1"' : ''}${label ? ` role="img" aria-label="${esc(label)}"` : ''}>${bg}${holds}${hands.map((h) => `<g class="hand" transform="${handTransform(h.side, h.x, h.y, h.k)}">${handShape(h.fingers)}</g>`).join('')}</svg>`;
}

/* ---------- views ---------- */
const routes = [];
const route = (re, fn) => routes.push([re, fn]);

let scrollGoal = null; // selector of the card to show after the next render, instead of the top of the page
function render() {
  const goal = scrollGoal; scrollGoal = null;
  stopTimer();
  document.body.classList.remove('running');
  const h = location.hash.slice(1) || '/';
  for (const [re, fn] of routes) { const m = h.match(re); if (m) { fn(...m.slice(1)); window.scrollTo(0, 0); if (goal) $view.querySelector(goal)?.scrollIntoView({ block: 'start' }); return; } }
  go('/');
}
window.addEventListener('hashchange', () => { if (!holdForUnsaved()) render(); });

function streak() {
  const days = new Set(state.history.map((s) => dayKey(s.date)));
  let n = 0; const d = new Date();
  if (!days.has(dayKey(d))) d.setDate(d.getDate() - 1);
  while (days.has(dayKey(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
function thisWeekCount() {
  const now = new Date(); const start = new Date(now); start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  return state.history.filter((s) => new Date(s.date) >= start).length;
}

/* Workouts list */
route(/^\/$/, () => {
  setChrome('HellHang', { tab: 'workouts' });
  const goal = state.settings.weeklyGoal || 3;
  const card = (w) => `<div class="card link" data-go="/workout/${w.id}">
      <div class="row between"><h3>${esc(w.name)}</h3><span class="chip ${w.builtin ? '' : 'accent'}">${w.builtin ? esc(w.level) : w.imported ? 'From HangTime' : 'Mine'}</span></div>
      ${w.desc ? `<p class="clamp">${esc(w.desc)}</p>` : ''}
      <p class="facts">${fmtLong(workoutDuration(w))} · ${w.exercises.length} exercise${w.exercises.length === 1 ? '' : 's'} · ${fmtLong(totalHangTime(w))} hanging</p>
    </div>`;
  $view.innerHTML = `
    <div class="stat-row">
      <div class="stat"><b>${streak()}</b><small>day streak</small></div>
      <div class="stat"><b>${thisWeekCount()}/${goal}</b><small>this week</small></div>
      <div class="stat"><b>${state.history.length}</b><small>sessions</small></div>
    </div>
    <button class="primary block" data-go="/edit/new">+ New workout</button>
    ${state.workouts.length ? `<div class="section-title">My workouts</div>${state.workouts.map(card).join('')}` : ''}
    <div class="section-title">Starter workouts</div>
    ${BUILTIN_WORKOUTS.map(card).join('')}`;
});

/* Workout detail */
route(/^\/workout\/(.+)$/, (id) => {
  draft = null;
  const w = getWorkout(id); if (!w) return go('/');
  setChrome(w.name, { back: true, tab: 'workouts' });
  $view.innerHTML = `
    <div class="intro">${w.desc ? `<p>${esc(w.desc)}</p>` : ''}<p class="facts">${fmtLong(workoutDuration(w))} · ${w.exercises.length} exercise${w.exercises.length === 1 ? '' : 's'}</p></div>
    <button class="primary block" data-go="/run/${w.id}">▶ Start workout</button>
    <div class="section-title">Exercises</div>
    ${w.exercises.map((e, i) => `<div class="card exercise" data-card="${i}">
        <div class="row between top"><h3><span class="num">${i + 1}</span>${esc(e.name)}</h3><button class="small" data-go="/edit/${w.id}/${i}">Edit</button></div>
        <p class="timing">${timingHTML(e)}</p>
        ${exerciseBoard(e)}
        <p class="caption">${captionText(e)}</p>
      </div>${e.restAfter && i < w.exercises.length - 1 ? `<div class="rest-row"><span>Rest</span><b>${fmtUnit(e.restAfter)}</b></div>` : ''}`).join('')}
    <div class="row actions">
      <button data-go="/edit/${w.id}" style="flex:1">${w.builtin ? 'Edit a copy' : 'Edit'}</button>
      <button id="dup" style="flex:1">Duplicate</button>
      ${w.builtin ? '' : '<button id="del" class="danger" style="flex:1">Delete</button>'}
    </div>`;
  $view.querySelector('#dup').onclick = () => {
    const c = clone(w); c.id = 'w-' + uid(); c.builtin = false; c.name = w.name + ' (copy)';
    state.workouts.unshift(c); save(); go('/edit/' + c.id);
  };
  const del = $view.querySelector('#del');
  if (del) del.onclick = async () => { if (await confirm('Delete this workout?')) { state.workouts = state.workouts.filter((x) => x.id !== w.id); save(); go('/'); } };
});

const fmtUnit = (sec) => (sec < 60 ? `${sec} s` : `${fmt(sec)} min`);
function timingHTML(e) {
  const parts = e.kind === 'pullups'
    ? [`<b>${e.pullups}</b> pull-ups in <b>${fmtUnit(e.hang)}</b>`]
    : [`<b>${e.reps}×</b> hang <b>${fmtUnit(e.hang)}</b>`, ...(e.reps > 1 ? [`rest <b>${fmtUnit(e.rest)}</b>`] : [])];
  if (e.sets > 1) parts.push(`<b>${e.sets}</b> sets, <b>${fmtUnit(e.setRest)}</b> between`);
  if (e.weight) parts.push(`<b>${weightText(e)}</b>`);
  return parts.map((p) => `<span>${p}</span>`).join('');
}
const weightText = (e) => `${e.weight > 0 ? '+' : ''}${e.weight} ${esc(state.settings.units)}`;
function captionText(e) {
  const l = holdLabel(e.board, e.left), r = holdLabel(e.board, e.right);
  const holds = l && r ? (l === r ? l : `${l} / ${r}`) : l ? `Left hand, ${l}` : r ? `Right hand, ${r}` : 'No hold picked';
  const right = fingersText(e.fingersR || e.fingers);
  const fl = r && !l ? right : fingersText(e.fingers), fr = l && !r ? fl : right;
  const grip = e.kind === 'pullups' ? '' : `${e.grip} · `;
  return esc(`${grip}${holds} · ${fl === fr ? fl : `L ${fl} / R ${fr}`}`);
}

function fingersText(f) {
  if (!f || f.every(Boolean)) return 'all fingers';
  return FINGERS.filter((_, i) => f[i]).join(' + ');
}

// How many fingers fit a hold, from labels such as "2F 25" (null = no limit known).
function holdFingers(boardId, holdId) {
  const l = holdLabel(boardId, holdId) || '';
  return /^mono/i.test(l) ? 1 : +(l.match(/^([1-4])F\b/)?.[1]) || null;
}
function fitNotes(e) {
  return [['left', 'Left', e.fingers], ['right', 'Right', e.fingersR || e.fingers]].map(([side, name, f]) => {
    const max = holdFingers(e.board, e[side]), n = f.filter(Boolean).length;
    return max && n > max ? `${name} hand: ${n} fingers are on, but this hold fits ${max}.` : '';
  }).filter(Boolean);
}

/* Workout editor */
let draft = null;
let saved = ''; // the draft as it was when the editor opened, to notice unsaved changes
let editHash = '';
let editing = null; // the exercise last worked on, so that saving returns to it
let picking = new WeakMap(); // exercise -> the hand that the next tapped hold is for
const pickHand = (e) => picking.get(e) || (!e.left ? 'left' : !e.right ? 'right' : 'left');
route(/^\/edit\/([^/]+)(?:\/(\d+))?$/, (id, focus) => {
  if (!draft || draft._for !== id) {
    const src = id === 'new' ? null : getWorkout(id);
    if (id !== 'new' && !src) return go('/');
    if (src?.builtin) { const c = clone(src); c.id = 'w-' + uid(); c.builtin = false; c.name = src.name + ' (my copy)'; state.workouts.unshift(c); save(); history.replaceState(null, '', '#/edit/' + c.id + (focus ? '/' + focus : '')); return render(); }
    draft = src ? clone(src) : { id: 'w-' + uid(), name: '', desc: '', level: 'Custom', exercises: [] };
    draft._for = id;
    saved = JSON.stringify(draft);
    editing = draft.exercises[focus] || null;
    // Only when the editor opens: later redraws must stay where the user is.
    if (editing) setTimeout(() => $view.querySelector(`[data-card="${focus}"]`)?.scrollIntoView({ block: 'start' }), 0);
  }
  editHash = location.hash;
  const keep = () => { const y = window.scrollY; render(); window.scrollTo(0, y); };
  setChrome(id === 'new' ? 'New workout' : 'Edit workout', { back: true, tab: 'workouts' });
  const n = (k, e, i, label, step = 1) => `<label class="field">${label}<input type="number" inputmode="numeric" min="0" step="${step}" data-ex="${i}" data-k="${k}" value="${e[k]}"></label>`;
  // The left hand's buttons run pinky to index, like the drawing above them.
  const fingerRow = (f, key, mirror) => { const b = FINGERS.map((name, fi) => `<button class="${f[fi] ? 'on' : ''}" aria-pressed="${!!f[fi]}" data-finger="${key}:${fi}">${name}</button>`); return `<div class="fingers">${(mirror ? b.reverse() : b).join('')}</div>`; };
  $view.innerHTML = `
    <label class="field">Name<input id="wname" value="${esc(draft.name)}" placeholder="e.g. Tuesday strength"></label>
    <label class="field">Description<textarea id="wdesc" rows="2">${esc(draft.desc)}</textarea></label>
    ${draft.exercises.map((e, i) => `<div class="card" data-card="${i}">
      <div class="row between"><h3>Exercise ${i + 1}</h3>
        <div class="row"><button class="small" data-mv="${i}:-1">↑</button><button class="small" data-mv="${i}:1">↓</button><button class="small" data-dupex="${i}">⧉</button><button class="small danger" data-rm="${i}">✕</button></div></div>
      <div class="grid2">
        <label class="field">Name<input data-ex="${i}" data-k="name" value="${esc(e.name)}"></label>
        <label class="field">Type<select data-ex="${i}" data-k="kind"><option value="hang" ${e.kind !== 'pullups' ? 'selected' : ''}>Hang</option><option value="pullups" ${e.kind === 'pullups' ? 'selected' : ''}>Pull-ups</option></select></label>
      </div>
      <div class="grid2">
        <label class="field">Board<select data-ex="${i}" data-k="board">${allBoards().map((b) => `<option value="${b.id}" ${b.id === e.board ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select></label>
        <label class="field">Grip<select data-ex="${i}" data-k="grip">${GRIPS.map((g) => `<option ${g === e.grip ? 'selected' : ''}>${g}</option>`).join('')}</select></label>
      </div>
      <div class="legend"><span><i style="background:var(--left)"></i>Left hand</span><span><i style="background:var(--right)"></i>Right hand</span><span><i style="background:var(--accent)"></i>Both</span></div>
      <div class="hand-pick">${['left', 'right'].map((h) => `<button class="small ${h}" data-hand="${i}:${h}" aria-pressed="${pickHand(e) === h}">${h === 'left' ? 'Left' : 'Right'}: ${esc(holdLabel(e.board, e[h]) || 'no hold')}</button>`).join('')}</div>
      <p class="guess">Tap a hold for the ${pickHand(e)} hand. Tap it again to clear it.</p>
      <div data-boardfor="${i}">${boardSVG(getBoard(e.board), { left: e.left, right: e.right, onPick: true })}</div>
      <div class="toggle"><span>Different fingers per hand</span><input type="checkbox" data-split="${i}" ${e.fingersR ? 'checked' : ''}></div>
      <div class="hands">${handSVG('left', e.fingers, `${i}:fingers`)}${handSVG('right', e.fingersR || e.fingers, `${i}:${e.fingersR ? 'fingersR' : 'fingers'}`)}</div>
      <div class="guess">${e.fingersR ? 'Left hand' : 'Both hands'}</div>
      ${fingerRow(e.fingers, `${i}:fingers`, e.fingersR)}
      ${e.fingersR ? `<div class="guess">Right hand</div>${fingerRow(e.fingersR, `${i}:fingersR`)}` : ''}
      ${fitNotes(e).map((t) => `<p class="fit-note">${t}</p>`).join('')}
      ${e.kind === 'pullups' ? `<div class="grid2">${n('pullups', e, i, 'Pull-ups')}${n('hang', e, i, 'Time for them (s)')}</div>` : `<div class="grid3">${n('hang', e, i, 'Hang (s)')}${n('rest', e, i, 'Rest (s)')}${n('reps', e, i, 'Hangs per set')}</div>`}
      <div class="grid3">${n('sets', e, i, 'Sets')}${n('setRest', e, i, 'Set rest (s)')}${n('restAfter', e, i, 'Rest after (s)')}</div>
      <label class="field">Added weight (${state.settings.units}, negative = assisted)<input type="number" step="0.5" data-ex="${i}" data-k="weight" value="${e.weight}"></label>
    </div>`).join('')}
    <button class="block" id="addEx">+ Add exercise</button>
    <div style="height:10px"></div>
    <button class="primary block" id="saveW">Save workout</button>`;

  $view.querySelectorAll('[data-card]').forEach((c) => {
    const touch = () => { editing = draft.exercises[+c.dataset.card]; };
    c.addEventListener('click', touch, true); c.addEventListener('change', touch, true);
  });
  $view.querySelector('#wname').oninput = (ev) => { draft.name = ev.target.value; };
  $view.querySelector('#wdesc').oninput = (ev) => { draft.desc = ev.target.value; };
  $view.querySelectorAll('[data-ex]').forEach((el) => {
    el.onchange = () => {
      const e = draft.exercises[+el.dataset.ex]; const k = el.dataset.k;
      e[k] = el.type === 'number' ? Math.max(k === 'weight' ? -999 : (k === 'reps' || k === 'sets') ? 1 : 0, +el.value || 0) : el.value;
      if (el.type === 'number') el.value = e[k];
      if (k === 'board') { e.left = e.right = null; }
      if (k === 'board' || k === 'kind') { if (e.kind === 'pullups' && !e.pullups) e.pullups = 5; keep(); }
    };
  });
  $view.querySelectorAll('[data-hand]').forEach((b) => {
    b.onclick = () => { const [i, hand] = b.dataset.hand.split(':'); picking.set(draft.exercises[+i], hand); keep(); };
  });
  $view.querySelectorAll('[data-boardfor]').forEach((wrap) => {
    wrap.onclick = (ev) => {
      const g = ev.target.closest('[data-hold]'); if (!g) return;
      const e = draft.exercises[+wrap.dataset.boardfor]; const hold = g.dataset.hold; const hand = pickHand(e);
      e[hand] = e[hand] === hold ? null : hold; // both hands may be on the same hold
      // Stay on this hand so it can be corrected, unless the other one still needs a hold.
      const other = hand === 'left' ? 'right' : 'left';
      picking.set(e, e[hand] && !e[other] ? other : hand); keep();
    };
  });
  $view.querySelectorAll('[data-finger]').forEach((b) => {
    b.onclick = () => { const [i, key, fi] = b.dataset.finger.split(':'); const f = draft.exercises[+i][key]; f[+fi] = !f[+fi]; if (!f.some(Boolean)) f[+fi] = true; keep(); };
  });
  $view.querySelectorAll('[data-split]').forEach((c) => { c.onchange = () => { const e = draft.exercises[+c.dataset.split]; if (c.checked) e.fingersR = e.fingers.slice(); else delete e.fingersR; keep(); }; });
  $view.querySelectorAll('[data-dupex]').forEach((b) => { b.onclick = () => { const i = +b.dataset.dupex; draft.exercises.splice(i + 1, 0, clone(draft.exercises[i])); keep(); }; });
  $view.querySelectorAll('[data-rm]').forEach((b) => { b.onclick = () => { draft.exercises.splice(+b.dataset.rm, 1); keep(); }; });
  $view.querySelectorAll('[data-mv]').forEach((b) => {
    b.onclick = () => { const [i, d] = b.dataset.mv.split(':').map(Number); const j = i + d; if (j < 0 || j >= draft.exercises.length) return; const a = draft.exercises; [a[i], a[j]] = [a[j], a[i]];
      // Follow the moved exercise, so the same one stays under the thumb.
      const top = (n) => $view.querySelector(`[data-card="${n}"]`).getBoundingClientRect().top;
      const was = top(i); keep(); window.scrollBy(0, top(j) - was); };
  });
  $view.querySelector('#addEx').onclick = () => {
    const prev = draft.exercises.at(-1);
    draft.exercises.push(prev ? { ...clone(prev), name: 'Hang ' + (draft.exercises.length + 1) } : {
      name: 'Hang 1', board: state.settings.activeBoard, left: null, right: null, grip: 'Half crimp', fingers: [true, true, true, true],
      hang: 10, rest: 5, reps: 1, sets: 3, setRest: 120, restAfter: 180, weight: 0,
    });
    editing = draft.exercises.at(-1);
    keep();
  };
  $view.querySelector('#saveW').onclick = () => {
    if (!draft.exercises.length) return alert('Add at least one exercise.');
    const w = clone(draft); delete w._for; w.name = w.name.trim() || 'My workout';
    const idx = state.workouts.findIndex((x) => x.id === w.id);
    if (idx >= 0) state.workouts[idx] = w; else state.workouts.unshift(w);
    const at = draft.exercises.indexOf(editing); if (at >= 0) scrollGoal = `[data-card="${at}"]`;
    save(); draft = null; history.replaceState(null, '', '#/'); go('/workout/' + w.id);
  };
});

/* Unsaved changes: ask before leaving the editor.
   Android's back button or gesture and the back arrow change the address first, so the editor stays on screen while
   asking and its address is put back if the user stays. Taps on the tab bar are held before they go anywhere. */
history.scrollRestoration = 'manual'; // going back must not scroll the editor that is still showing
let asking = false;
function hasUnsaved() {
  if (!draft || !$view.querySelector('#saveW')) return false;
  if ($view.contains(document.activeElement)) document.activeElement.blur(); // stores a field that is still being typed in
  return JSON.stringify(draft) !== saved;
}
async function askDiscard() {
  asking = true;
  const discard = !(await ask('You have changes that are not saved.', 'Keep editing', 'Discard changes'));
  asking = false;
  if (discard) draft = null;
  return discard;
}
function holdForUnsaved() {
  if (asking) return true;
  if (location.hash === editHash || !hasUnsaved()) return false;
  askDiscard().then((discard) => {
    if (discard) return render();
    if (location.hash !== editHash) history.pushState(null, '', editHash);
    drawUpdate();
  });
  return true;
}
document.querySelector('.tabbar').addEventListener('click', async (e) => {
  const a = e.target.closest('a'); if (!a || !hasUnsaved()) return;
  e.preventDefault();
  if (await askDiscard()) go(a.getAttribute('href').slice(1));
});
window.addEventListener('beforeunload', (e) => { if (hasUnsaved()) e.preventDefault(); });

/* ---------- timer ---------- */
let T = null;
let audio = null;
let wakeLock = null;
const audioCtx = () => (audio = audio || new (window.AudioContext || window.webkitAudioContext)());
function beep(freq = 880, ms = 120, vol = 0.25) {
  if (!state.settings.beeps) return;
  try {
    const a = audioCtx();
    const o = a.createOscillator(); const g = a.createGain();
    o.frequency.value = freq; o.type = 'sine'; g.gain.value = vol;
    o.connect(g).connect(a.destination); o.start(); o.stop(a.currentTime + ms / 1000);
  } catch {}
}

/* ---------- end of hang sound ----------
   Chosen in Settings. Each sound is a list of tones: at = start (s), dur = length (s), f = pitch (Hz),
   ring = fades out like a struck bell, trill = fast wobble like the pea in a whistle.
   Only 'three' counts down (the timer beeps at 3, 2 and 1); the others sound once, when the hang is over. */
const REST_TONE = { at: 0, dur: 0.3, f: 660, vol: 0.25 };
const bell = (at) => [[1, 0.3], [2.01, 0.18], [2.76, 0.12], [4.07, 0.07]].map(([k, vol]) => ({ at, dur: 1.4, f: 620 * k, vol, ring: true }));
const END_SOUNDS = {
  three: { name: 'Three short beeps', hint: 'Counts down the last 3 seconds', tones: [REST_TONE] },
  long: { name: 'One longer beep', tones: [{ at: 0, dur: 0.9, f: 660, vol: 0.35 }] },
  double: { name: 'Double beep', tones: [0, 0.24].map((at) => ({ at, dur: 0.14, f: 990, vol: 0.35 })) },
  falling: { name: 'Falling tones', tones: [1047, 784, 523].map((f, i) => ({ at: i * 0.17, dur: i === 2 ? 0.4 : 0.16, f, vol: 0.35 })) },
  bell: { name: 'Boxing bell', tones: [...bell(0), ...bell(0.3)] },
  whistle: { name: 'Whistle', tones: [{ at: 0, dur: 0.75, f: 2700, vol: 0.3, trill: true }] },
  buzzer: { name: 'Buzzer', tones: [{ at: 0, dur: 0.8, f: 233, vol: 0.16, type: 'square' }, { at: 0, dur: 0.8, f: 311, vol: 0.12, type: 'square' }] },
  none: { name: 'No sound', tones: [] },
};
const endSoundKey = () => (Object.hasOwn(END_SOUNDS, state.settings.endSound) ? state.settings.endSound : 'three');
const endLength = (key) => Math.max(0, ...END_SOUNDS[key].tones.map((t) => t.at + t.dur));
let playing = [];
function stopTones() { playing.forEach((o) => { try { o.stop(); } catch {} }); playing = []; }
function playTones(tones) {
  if (!state.settings.beeps) return;
  stopTones();
  try {
    const a = audioCtx(); if (a.state === 'suspended') a.resume();
    const now = a.currentTime + 0.02;
    tones.forEach(({ at, dur, f, vol, type = 'sine', ring, trill }) => {
      const t = now + at; const o = a.createOscillator(); const g = a.createGain();
      o.type = type; o.frequency.value = f;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.008);
      if (ring) g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      else { g.gain.setValueAtTime(vol, t + dur - 0.02); g.gain.linearRampToValueAtTime(0, t + dur); }
      if (trill) {
        const w = a.createOscillator(); const depth = a.createGain();
        w.frequency.value = 32; depth.gain.value = 160;
        w.connect(depth).connect(o.frequency); w.start(t); w.stop(t + dur); playing.push(w);
      }
      o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur); playing.push(o);
    });
  } catch {}
}
// The Try button plays what the timer would, countdown included.
function tryEndSound(key) {
  const { tones } = END_SOUNDS[key];
  if (key !== 'three') return playTones(tones);
  playTones([...[0, 1, 2].map((at) => ({ at, dur: 0.12, f: 880, vol: 0.25 })), ...tones.map((t) => ({ ...t, at: t.at + 3 }))]);
}
window.addEventListener('hashchange', stopTones);
function say(text) {
  if (!state.settings.voice || !('speechSynthesis' in window)) return;
  speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.rate = 1.05; speechSynthesis.speak(u);
}
function buzz(p) { if (state.settings.vibrate && navigator.vibrate) navigator.vibrate(p); }
async function lockScreen() { try { wakeLock = await navigator.wakeLock?.request('screen'); } catch {} }
function stopTimer() {
  if (!T) return;
  clearInterval(T.iv); T = null;
  try { wakeLock?.release(); } catch {} wakeLock = null;
  if ('speechSynthesis' in window) speechSynthesis.cancel();
}
document.addEventListener('visibilitychange', () => { if (T && !document.hidden) lockScreen(); });

const PHASE_LABEL = { prep: 'Get ready', hang: 'Hang', pull: 'Pull-ups', rest: 'Rest', setrest: 'Set rest', exrest: 'Next exercise', done: 'Done' };

route(/^\/run\/(.+)$/, (id) => {
  const w = getWorkout(id); if (!w) return go('/');
  document.body.classList.add('running');
  const phases = buildPhases(w, state.settings.prep);
  T = { w, phases, i: 0, left: phases[0].dur, paused: false, last: performance.now(), started: Date.now(), hangDone: 0, lastSec: null };
  // unlock audio on iOS: this route is entered from a tap
  beep(1, 1, 0.001);
  lockScreen();
  $view.innerHTML = `<div class="timer" id="tm">
      <div style="width:100%">
        <div class="counts" id="tmTop"></div>
        <div class="ex-name" id="tmEx"></div><div class="meta" id="tmGrip"></div>
      </div>
      <div><div class="phase" id="tmPhase"></div><div class="big" id="tmBig"></div><div class="meta" id="tmNext"></div></div>
      <div class="mini-board" id="tmBoard"></div>
      <div style="width:100%;display:flex;flex-direction:column;align-items:center;gap:14px">
        <div class="bar"><div id="tmBar"></div></div>
        <div class="controls"><button id="tmPrev">⏮</button><button id="tmPause">Pause</button><button id="tmSkip">⏭</button></div>
        <div class="controls"><button id="tmQuit">End workout</button></div>
      </div></div>`;
  const total = phases.reduce((t, p) => t + p.dur, 0);
  const el = (x) => $view.querySelector(x);

  const isWork = (p) => p?.type === 'hang' || p?.type === 'pull';
  // The countdown always runs before a hang starts; at the end of a hang only if that sound is chosen.
  const countsDown = (i) => !isWork(phases[i]) || isWork(phases[i + 1]) || endSoundKey() === 'three';
  function enter(i) {
    const afterWork = i > T.i && isWork(phases[T.i]);
    T.i = i; T.lastSec = null;
    if (i >= phases.length) return finish(true);
    const p = phases[i]; T.left = p.dur;
    const e = w.exercises[p.ex];
    el('#tm').className = 'timer ' + (p.type === 'pull' ? 'hang' : p.type);
    el('#tmPhase').textContent = PHASE_LABEL[p.type];
    el('#tmEx').textContent = e.name;
    el('#tmGrip').innerHTML = captionText(e) + (e.weight ? ` · ${weightText(e)}` : '');
    const count = (label, n, of) => `<div><small>${label}</small><b>${n}/${of}</b></div>`;
    el('#tmTop').innerHTML = count('Exercise', p.ex + 1, w.exercises.length) + (e.sets > 1 ? count('Set', p.set, e.sets) : '') + count(e.kind === 'pullups' ? 'Round' : 'Hang', p.rep, e.reps);
    el('#tmBoard').innerHTML = exerciseBoard(e);
    const nx = phases[i + 1];
    el('#tmNext').textContent = nx ? `Next: ${PHASE_LABEL[nx.type]}, ${fmtUnit(nx.dur)}` : 'Last one!';
    if (p.type === 'hang') { beep(1320, 350, 0.35); buzz([300]); say(p.rep === 1 ? `${e.grip}. Hang` : 'Hang'); }
    else if (p.type === 'pull') { beep(1320, 350, 0.35); buzz([300]); say(`${e.pullups} pull-ups`); el('#tmPhase').textContent = `${e.pullups} pull-ups`; }
    else if (p.type === 'prep') { say(`Get ready. ${e.name}`); }
    else if (p.type === 'exrest') { restSound(afterWork); buzz([150, 80, 150]); say(`Rest. Next: ${e.name}`); }
    else { restSound(afterWork); buzz([150, 80, 150]); say(p.type === 'setrest' ? `Set done. Rest ${fmt(p.dur)} seconds` : 'Rest'); }
    draw();
  }
  function restSound(afterWork) { playTones(afterWork ? END_SOUNDS[endSoundKey()].tones : [REST_TONE]); }
  function draw() {
    const p = phases[T.i]; if (!p) return;
    el('#tmBig').textContent = fmt(Math.ceil(T.left));
    const elapsed = phases.slice(0, T.i).reduce((t, x) => t + x.dur, 0) + (p.dur - T.left);
    el('#tmBar').style.width = (100 * elapsed / total).toFixed(1) + '%';
  }
  function tick() {
    const now = performance.now(); const dt = (now - T.last) / 1000; T.last = now;
    if (T.paused) return;
    const p = phases[T.i];
    T.left -= dt;
    if (p.type === 'hang' || p.type === 'pull') T.hangDone += dt;
    const sec = Math.ceil(T.left);
    if (sec !== T.lastSec && sec <= 3 && sec > 0) { if (countsDown(T.i)) beep(880, 120); if (sec <= 3 && p.dur > 4 && p.type !== 'hang' && p.type !== 'pull') say(String(sec)); }
    T.lastSec = sec;
    if (T.left <= 0) enter(T.i + 1); else draw();
  }
  function finish(completed) {
    const dur = (Date.now() - T.started) / 1000; const hd = T.hangDone;
    if (hd > 3) {
      state.history.push({ id: uid(), date: new Date().toISOString(), workoutId: w.id, name: w.name, duration: Math.round(dur), hangTime: Math.round(hd), completed });
      save();
    }
    stopTimer();
    el('#tm').className = 'timer done';
    el('#tmPhase').textContent = completed ? 'Workout complete' : 'Workout ended';
    el('#tmBig').textContent = '✓';
    el('#tmEx').textContent = w.name; el('#tmTop').textContent = ''; el('#tmGrip').textContent = '';
    el('#tmNext').textContent = `${fmtLong(dur)} · ${Math.round(hd)}s hanging`;
    el('#tmBoard').innerHTML = '';
    el('.controls').innerHTML = `<button id="tmLog">Log a max hang</button>`;
    el('#tmQuit').textContent = 'Close';
    el('#tmQuit').onclick = () => go('/progress');
    el('#tmLog').onclick = () => go('/log/maxhang');
    if (completed) {
      // The last hang ends with the chosen sound too, then the closing melody.
      const key = endSoundKey(); const own = key === 'three' ? [] : END_SOUNDS[key].tones;
      const at = own.length ? endLength(key) + 0.25 : 0;
      playTones([...own, { at, dur: 0.2, f: 1320, vol: 0.25 }, { at: at + 0.22, dur: 0.4, f: 1760, vol: 0.25 }]);
      say('Workout complete. Nice work.');
    }
  }
  el('#tmPause').onclick = () => { T.paused = !T.paused; el('#tmPause').textContent = T.paused ? 'Resume' : 'Pause'; if (T.paused) speechSynthesis?.cancel(); };
  el('#tmSkip').onclick = () => enter(T.i + 1);
  el('#tmPrev').onclick = () => enter(T.left < phases[T.i].dur - 1.5 ? T.i : Math.max(0, T.i - 1));
  el('#tmQuit').onclick = async () => { if (await confirm('End this workout now?')) finish(false); };
  T.iv = setInterval(tick, 100);
  enter(0);
});

/* ---------- boards ---------- */
route(/^\/boards$/, () => {
  bdraft = null;
  setChrome('Boards', { tab: 'boards' });
  $view.innerHTML = `
    <p class="guess">Your main board is used as the default for new exercises.</p>
    ${allBoards().map((b) => `<div class="card">
      <div class="row between"><h3>${esc(b.name)}</h3>${b.id === state.settings.activeBoard ? '<span class="chip accent">Main board</span>' : `<button class="small" data-main="${b.id}">Set as main</button>`}</div>
      <p>${b.holds.length} holds${b.builtin ? '' : ' · custom'}</p>
      ${boardSVG(b)}
      <div class="row wrap" style="margin-top:8px">
        <label class="btn small">${state.photos?.[b.id] ? 'Replace photo' : b.photo ? 'Use your own photo' : 'Use a photo of your board'}<input type="file" accept="image/*" data-photo="${b.id}" hidden></label>
        ${state.photos?.[b.id] ? `<button class="small" data-go="/photo/${b.id}">Line up photo</button><button class="small danger" data-rmphoto="${b.id}">Remove photo</button>` : ''}
      </div>
      ${b.holds.some((h) => h.n != null) ? `<p class="guess">Hold numbers used by HangTime exports (my guess, please check):</p>${boardSVG(b, { nums: true })}` : ''}
      ${b.builtin ? '' : `<div class="row" style="margin-top:8px"><button class="small" data-go="/board/${b.id}">Edit</button><button class="small danger" data-delb="${b.id}">Delete</button></div>`}
    </div>`).join('')}
    <button class="primary block" data-go="/board/new">+ Add your own board</button>`;
  $view.querySelectorAll('[data-main]').forEach((b) => { b.onclick = () => { state.settings.activeBoard = b.dataset.main; save(); render(); }; });
  $view.querySelectorAll('[data-photo]').forEach((inp) => {
    inp.onchange = async () => {
      const f = inp.files[0]; if (!f) return;
      try {
        const data = await shrinkImage(f, 1400);
        const b = getBoard(inp.dataset.photo); const maxY = Math.max(...b.holds.map((h) => h.y + h.h)) + 30;
        state.photos = state.photos || {};
        state.photos[b.id] = { data, x: 0, y: 0, w: 1000, h: maxY };
        if (!save()) { delete state.photos[b.id]; await alert('The photo is too large to store. Try a smaller one.'); return render(); }
        go('/photo/' + b.id);
      } catch { alert('Could not read that image.'); }
    };
  });
  $view.querySelectorAll('[data-rmphoto]').forEach((b) => { b.onclick = async () => { if (await confirm(getBoard(b.dataset.rmphoto).photo ? 'Remove your photo and go back to the one that comes with the app?' : 'Remove the photo from this board?')) { delete state.photos[b.dataset.rmphoto]; save(); render(); } }; });
  $view.querySelectorAll('[data-delb]').forEach((b) => {
    b.onclick = async () => { if (!(await confirm('Delete this board?'))) return; state.boards = state.boards.filter((x) => x.id !== b.dataset.delb); if (state.settings.activeBoard === b.dataset.delb) state.settings.activeBoard = 'onsight'; save(); render(); };
  });
});

async function shrinkImage(file, maxW) {
  const url = URL.createObjectURL(file);
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
  const k = Math.min(1, maxW / img.naturalWidth);
  const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
  return c.toDataURL('image/jpeg', 0.8);
}

// Line up a board photo under the hold outlines.
route(/^\/photo\/(.+)$/, (id) => {
  const b = getBoard(id); const ph = state.photos?.[b.id]; if (!ph) return go('/boards');
  setChrome('Line up photo', { back: true, tab: 'boards' });
  const maxY = Math.max(...b.holds.map((h) => h.y + h.h)) + 30;
  const sl = (k, label, min, max) => `<label class="field">${label} <span id="v-${k}">${Math.round(ph[k])}</span><input type="range" min="${min}" max="${max}" value="${ph[k]}" data-k="${k}"></label>`;
  $view.innerHTML = `
    <p class="guess">Tip: take the photo straight on and crop it to the edges of the board. Then move and stretch it until the outlines sit on the holds.</p>
    <div id="pv" style="position:sticky;top:60px;z-index:2;background:var(--bg);padding-bottom:8px">${boardSVG(b)}</div>
    <div class="card">
      <div class="grid2">${sl('x', 'Move left / right', -500, 500)}${sl('y', 'Move up / down', -300, 300)}</div>
      <div class="grid2">${sl('w', 'Width', 300, 2000)}${sl('h', 'Height', 100, 1200)}</div>
      <div class="row wrap"><button class="small" id="fit">Reset</button><button class="small" data-nudge="x:-2">◀</button><button class="small" data-nudge="x:2">▶</button><button class="small" data-nudge="y:-2">▲</button><button class="small" data-nudge="y:2">▼</button></div>
    </div>
    <button class="primary block" id="donePh">Done</button>`;
  const redraw = () => { $view.querySelector('#pv').innerHTML = boardSVG(b); ['x', 'y', 'w', 'h'].forEach((k) => { $view.querySelector('#v-' + k).textContent = Math.round(ph[k]); $view.querySelector(`[data-k="${k}"]`).value = ph[k]; }); };
  $view.querySelectorAll('input[type=range]').forEach((r) => { r.oninput = () => { ph[r.dataset.k] = +r.value; redraw(); }; r.onchange = save; });
  $view.querySelectorAll('[data-nudge]').forEach((btn) => { btn.onclick = () => { const [k, d] = btn.dataset.nudge.split(':'); ph[k] += +d; redraw(); save(); }; });
  $view.querySelector('#fit').onclick = () => { Object.assign(ph, { x: 0, y: 0, w: 1000, h: maxY }); redraw(); save(); };
  $view.querySelector('#donePh').onclick = () => { save(); history.back(); };
});

// Custom board editor: holds are laid out automatically in rows.
let bdraft = null;
function layoutHolds(rows) {
  const holds = []; let y = 30;
  rows.forEach((row, ri) => {
    const items = row.filter((h) => h.label.trim()); if (!items.length) return;
    const gap = 20, usable = 940 - gap * (items.length - 1), w = usable / items.length;
    items.forEach((h, i) => holds.push({ id: `r${ri}h${i}`, label: h.label.trim(), type: h.type, x: 30 + i * (w + gap), y, w, h: h.type === 'jug' || h.type === 'sloper' ? 60 : 44, depth: +h.depth || undefined }));
    y += (items.some((h) => h.type === 'jug' || h.type === 'sloper') ? 60 : 44) + 24;
  });
  return holds;
}
route(/^\/board\/(.+)$/, (id) => {
  if (!bdraft || bdraft._for !== id) {
    const src = state.boards.find((b) => b.id === id);
    if (id !== 'new' && !src) return go('/boards');
    bdraft = src ? { ...clone(src), rows: src.rows } : { id: 'b-' + uid(), name: '', rows: [[{ label: 'Jug', type: 'jug' }, { label: 'Jug', type: 'jug' }], [{ label: '20mm', type: 'edge', depth: 20 }, { label: '20mm', type: 'edge', depth: 20 }]] };
    bdraft._for = id;
  }
  setChrome(id === 'new' ? 'New board' : 'Edit board', { back: true, tab: 'boards' });
  const types = ['edge', 'jug', 'sloper', 'pocket', 'pinch'];
  $view.innerHTML = `
    <label class="field">Board name<input id="bname" value="${esc(bdraft.name)}" placeholder="e.g. Home board, Gym board"></label>
    <p class="guess">Describe the board row by row, left to right. The drawing updates as you go.</p>
    <div id="bprev">${boardSVG({ holds: layoutHolds(bdraft.rows) })}</div>
    ${bdraft.rows.map((row, ri) => `<div class="card"><div class="row between"><h3>Row ${ri + 1}</h3><button class="small danger" data-rmrow="${ri}">Remove row</button></div>
      ${row.map((h, hi) => `<div class="grid3">
        <label class="field">Label<input data-h="${ri}:${hi}:label" value="${esc(h.label)}"></label>
        <label class="field">Type<select data-h="${ri}:${hi}:type">${types.map((t) => `<option ${t === h.type ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        <label class="field">Depth mm<input type="number" data-h="${ri}:${hi}:depth" value="${h.depth ?? ''}"></label></div>`).join('')}
      <div class="row"><button class="small" data-addh="${ri}">+ Hold</button>${row.length > 1 ? `<button class="small" data-poph="${ri}">− Hold</button>` : ''}</div></div>`).join('')}
    <button class="block" id="addRow">+ Add row</button><div style="height:10px"></div>
    <button class="primary block" id="saveB">Save board</button>`;
  $view.querySelector('#bname').oninput = (e) => { bdraft.name = e.target.value; };
  $view.querySelectorAll('[data-h]').forEach((el) => {
    el.oninput = el.onchange = () => {
      const [ri, hi, k] = el.dataset.h.split(':'); bdraft.rows[ri][hi][k] = el.value;
      $view.querySelector('#bprev').innerHTML = boardSVG({ holds: layoutHolds(bdraft.rows) });
    };
  });
  $view.querySelectorAll('[data-addh]').forEach((b) => { b.onclick = () => { bdraft.rows[b.dataset.addh].push({ label: '20mm', type: 'edge', depth: 20 }); render(); }; });
  $view.querySelectorAll('[data-poph]').forEach((b) => { b.onclick = () => { bdraft.rows[b.dataset.poph].pop(); render(); }; });
  $view.querySelectorAll('[data-rmrow]').forEach((b) => { b.onclick = () => { bdraft.rows.splice(+b.dataset.rmrow, 1); render(); }; });
  $view.querySelector('#addRow').onclick = () => { bdraft.rows.push([{ label: '15mm', type: 'edge', depth: 15 }, { label: '15mm', type: 'edge', depth: 15 }]); render(); };
  $view.querySelector('#saveB').onclick = () => {
    const holds = layoutHolds(bdraft.rows); if (!holds.length) return alert('Add at least one hold.');
    const b = { id: bdraft.id, name: bdraft.name.trim() || 'My board', rows: bdraft.rows, holds };
    const i = state.boards.findIndex((x) => x.id === b.id);
    if (i >= 0) state.boards[i] = b; else state.boards.push(b);
    save(); bdraft = null; history.replaceState(null, '', '#/'); go('/boards');
  };
});

/* ---------- progress ---------- */
function lineChart(points, unit) {
  if (points.length < 2) return '<p class="empty">Log at least two entries to see a chart.</p>';
  const W = 600, Hh = 220, P = 34;
  const xs = points.map((p) => +new Date(p.date)), ys = points.map((p) => p.v);
  const x0 = Math.min(...xs), x1 = Math.max(...xs) || x0 + 1, y0 = Math.min(...ys), y1 = Math.max(...ys);
  const pad = (y1 - y0) * 0.15 || 1;
  const sx = (x) => P + (W - 2 * P) * (x1 === x0 ? 0.5 : (x - x0) / (x1 - x0));
  const sy = (y) => Hh - P - (Hh - 2 * P) * ((y - (y0 - pad)) / ((y1 + pad) - (y0 - pad)));
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${sx(+new Date(p.date)).toFixed(1)},${sy(p.v).toFixed(1)}`).join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${Hh}">
    <line class="axis" x1="${P}" y1="${Hh - P}" x2="${W - P}" y2="${Hh - P}"/>
    <text x="${P}" y="${Hh - 12}">${new Date(x0).toLocaleDateString()}</text>
    <text x="${W - P}" y="${Hh - 12}" text-anchor="end">${new Date(x1).toLocaleDateString()}</text>
    <text x="4" y="${sy(y1) + 4}">${+y1.toFixed(1)}${unit}</text><text x="4" y="${sy(y0) + 4}">${+y0.toFixed(1)}${unit}</text>
    <path class="line" d="${d}"/>${points.map((p) => `<circle r="4" cx="${sx(+new Date(p.date))}" cy="${sy(p.v)}"/>`).join('')}</svg>`;
}

route(/^\/progress$/, () => {
  setChrome('Progress', { tab: 'progress' });
  const u = state.settings.units;
  const mh = state.logs.filter((l) => l.kind === 'maxhang').sort((a, b) => a.date.localeCompare(b.date));
  const pu = state.logs.filter((l) => l.kind === 'pullup').sort((a, b) => a.date.localeCompare(b.date));
  // last 28 days calendar
  const days = new Set(state.history.map((s) => dayKey(s.date)));
  const cal = []; const d = new Date(); d.setDate(d.getDate() - 27);
  for (let i = 0; i < 28; i++) { cal.push(`<div class="${days.has(dayKey(d)) ? 'on' : ''}" title="${dayKey(d)}"></div>`); d.setDate(d.getDate() + 1); }
  const totalHang = state.history.reduce((t, s) => t + (s.hangTime || 0), 0);
  const best = mh.length ? Math.max(...mh.map((l) => l.pct)) : null;
  $view.innerHTML = `
    <div class="stat-row">
      <div class="stat"><b>${streak()}</b><small>day streak</small></div>
      <div class="stat"><b>${fmtLong(totalHang)}</b><small>total hang</small></div>
      <div class="stat"><b>${best ? best + '%' : '–'}</b><small>best max hang</small></div>
    </div>
    <div class="section-title">Last 4 weeks</div><div class="calendar">${cal.join('')}</div>
    <div class="section-title">Max hangs (% of bodyweight)</div>
    ${lineChart(mh.map((l) => ({ date: l.date, v: l.pct })), '%')}
    <div class="row" style="margin:8px 0"><button class="small" data-go="/log/maxhang">+ Log max hang</button></div>
    <div class="section-title">Pull-ups (max reps)</div>
    ${lineChart(pu.map((l) => ({ date: l.date, v: l.reps })), '')}
    <div class="row" style="margin:8px 0"><button class="small" data-go="/log/pullup">+ Log pull-ups</button></div>
    <div class="section-title">Session history</div>
    ${state.history.length ? state.history.slice().reverse().slice(0, 50).map((s) => `<div class="card"><div class="row between"><h3>${esc(s.name)}</h3><span class="chip">${new Date(s.date).toLocaleDateString()}</span></div>
      <p>${fmtLong(s.duration)} · ${s.hangTime}s hanging${s.completed ? '' : ' · ended early'}</p></div>`).join('') : '<p class="empty">No sessions yet. Start a workout!</p>'}
    ${[...mh, ...pu].length ? `<div class="section-title">Logged tests</div>${[...mh, ...pu].sort((a, b) => b.date.localeCompare(a.date)).map((l) => `<div class="card row between"><span>${l.kind === 'maxhang' ? `Max hang ${l.hold}: ${l.added >= 0 ? '+' : ''}${l.added}${u} for ${l.secs}s (${l.pct}%)` : `Pull-ups: ${l.reps} reps${l.added ? ` @ +${l.added}${u}` : ''}`}<br><small class="guess">${new Date(l.date).toLocaleDateString()}</small></span><button class="small danger" data-dellog="${l.id}">✕</button></div>`).join('')}` : ''}`;
  $view.querySelectorAll('[data-dellog]').forEach((b) => { b.onclick = () => { state.logs = state.logs.filter((l) => l.id !== b.dataset.dellog); save(); render(); }; });
});

route(/^\/log\/(maxhang|pullup)$/, (kind) => {
  document.body.classList.remove('running');
  setChrome(kind === 'maxhang' ? 'Log max hang' : 'Log pull-ups', { back: true, tab: 'progress' });
  const u = state.settings.units, bw = state.settings.bodyweight;
  $view.innerHTML = kind === 'maxhang' ? `
    <p class="guess">Percent of bodyweight = (bodyweight + added weight) ÷ bodyweight. Your bodyweight is ${bw} ${u} (change it in Settings).</p>
    <label class="field">Hold<input id="hold" value="20mm edge"></label>
    <div class="grid2"><label class="field">Added weight (${u}, negative = assisted)<input id="added" type="number" step="0.5" value="0"></label>
    <label class="field">Hang time (s)<input id="secs" type="number" value="10"></label></div>
    <label class="field">Date<input id="date" type="date" value="${dayKey(new Date())}"></label>
    <button class="primary block" id="saveLog">Save</button>` : `
    <div class="grid2"><label class="field">Max reps<input id="reps" type="number" value="8"></label>
    <label class="field">Added weight (${u})<input id="added" type="number" step="0.5" value="0"></label></div>
    <label class="field">Date<input id="date" type="date" value="${dayKey(new Date())}"></label>
    <button class="primary block" id="saveLog">Save</button>`;
  $view.querySelector('#saveLog').onclick = () => {
    const v = (id) => $view.querySelector('#' + id).value;
    const date = new Date(v('date') + 'T12:00:00').toISOString();
    const added = +v('added') || 0;
    if (kind === 'maxhang') state.logs.push({ id: uid(), kind, date, hold: v('hold'), added, secs: +v('secs') || 10, pct: Math.round(100 * (bw + added) / bw) });
    else state.logs.push({ id: uid(), kind, date, reps: +v('reps') || 0, added });
    save(); go('/progress');
  };
});

/* ---------- app updates ---------- */
const UPDATE_TEXT = {
  idle: () => '', checking: () => 'Checking for a new version…', latest: () => 'You have the latest version.',
  ready: () => `Version ${update.next || ''} is ready to install.`.replace('  ', ' '), installing: () => 'Installing…',
  offline: () => 'Could not check. Are you online?', failed: () => 'The download did not finish. Please try again.',
  unsupported: () => 'Updates are not available in this browser window.',
};
const $updateBar = document.getElementById('updateBar');
let updateLater = false;
function drawUpdate() {
  const ready = update.status === 'ready';
  // Only on the main tabs: never during a workout or over an unsaved edit. Settings has its own card.
  const mainTab = ['', '#/', '#/boards', '#/progress'].includes(location.hash);
  $updateBar.hidden = !ready || updateLater || !mainTab;
  if (!$updateBar.hidden) $updateBar.querySelector('p').textContent = `${UPDATE_TEXT.ready()} Your workouts and history stay.`;
  const card = document.getElementById('updateCard'); if (!card) return;
  card.querySelector('h3').textContent = `HellHang${update.current ? ` ${update.current}` : ''}`;
  card.querySelector('#updateText').textContent = UPDATE_TEXT[update.status]();
  const b = card.querySelector('button');
  b.textContent = ready ? 'Install update' : 'Check for updates';
  b.classList.toggle('primary', ready);
  b.disabled = ['checking', 'installing', 'unsupported'].includes(update.status);
  b.onclick = ready ? installUpdate : checkForUpdate;
}
$updateBar.querySelector('#updateNow').onclick = installUpdate;
$updateBar.querySelector('#updateLater').onclick = () => { updateLater = true; drawUpdate(); };
window.addEventListener('hashchange', drawUpdate);

/* ---------- settings ---------- */
route(/^\/settings$/, () => {
  setChrome('Settings', { tab: 'settings' });
  const s = state.settings;
  const tg = (k, label) => `<div class="toggle"><span>${label}</span><input type="checkbox" data-set="${k}" ${s[k] ? 'checked' : ''}></div>`;
  $view.innerHTML = `
    <div class="section-title" id="themeTitle" style="margin-top:8px">Colours</div>
    <div class="themes" role="radiogroup" aria-labelledby="themeTitle">${Object.entries(THEMES).map(([k, name]) => `<button role="radio" aria-checked="${s.theme === k}" data-palette="${k}"><span class="dots">${['accent', 'hang', 'rest', 'prep'].map((c) => `<i style="background:var(--${c})"></i>`).join('')}</span>${name}</button>`).join('')}</div>
    <div class="section-title">Training</div>
    <div class="card">
      <div class="grid2">
        <label class="field">Bodyweight<input type="number" step="0.5" data-num="bodyweight" value="${s.bodyweight}"></label>
        <label class="field">Units<select data-sel="units"><option ${s.units === 'kg' ? 'selected' : ''}>kg</option><option ${s.units === 'lb' ? 'selected' : ''}>lb</option></select></label>
        <label class="field">Get-ready time (s)<input type="number" data-num="prep" value="${s.prep}"></label>
        <label class="field">Weekly goal (sessions)<input type="number" data-num="weeklyGoal" value="${s.weeklyGoal || 3}"></label>
      </div>
    </div>
    <div class="card">${tg('beeps', 'Beeps')}${tg('voice', 'Voice cues (spoken countdown and exercise names)')}${tg('vibrate', 'Vibration (Android)')}</div>
    <div class="section-title" id="endTitle">End of hang sound</div>
    <fieldset class="card sounds" id="endSounds" aria-labelledby="endTitle">
      <p>Plays when a hang or a set of pull-ups is over. Three short beeps always count down to the next start.</p>
      ${Object.entries(END_SOUNDS).map(([k, o]) => `<div class="sound"><label><input type="radio" name="endSound" value="${k}" ${endSoundKey() === k ? 'checked' : ''}><span>${o.name}${o.hint ? `<small>${o.hint}</small>` : ''}</span></label>${o.tones.length ? `<button type="button" class="small" data-try="${k}" aria-label="Try ${o.name}">Try</button>` : ''}</div>`).join('')}
      <p id="endOff">Turn on Beeps above to use these sounds.</p>
    </fieldset>
    <div class="section-title">Your data</div>
    <div class="card"><p>Everything is stored on this device only.</p>
      <div class="row wrap" style="margin-top:8px"><button id="exp">Export backup</button><label class="btn">Import backup<input id="imp" type="file" accept="application/json" hidden></label><button class="danger" id="wipe">Erase all</button></div></div>
    <div class="section-title">HangTime</div>
    <div class="card"><p>Import workouts from a HangTime profile export (.json). They are added to My workouts on the 2Climb Onsight board.</p>
      <label class="btn" style="display:inline-block;margin-top:8px">Import HangTime export<input id="impHT" type="file" accept="application/json,.json" hidden></label></div>
    <div class="section-title">Install</div>
    <div class="card"><p>On iPhone: tap Share, then “Add to Home Screen”. On Android: open the browser menu and choose “Install app”.</p></div>
    <div class="section-title">App version</div>
    <div class="card" id="updateCard"><h3></h3><p id="updateText" role="status"></p>
      <p>Updating keeps your workouts, boards, history and settings.</p>
      <button style="margin-top:8px"></button></div>`;
  drawUpdate();
  $view.querySelectorAll('.themes [data-palette]').forEach((b) => {
    b.onclick = () => {
      s.theme = b.dataset.palette; save(); applyTheme();
      $view.querySelectorAll('.themes [data-palette]').forEach((x) => x.setAttribute('aria-checked', x === b));
    };
  });
  function drawSounds() {
    $view.querySelector('#endSounds').disabled = !s.beeps;
    $view.querySelector('#endOff').hidden = s.beeps;
    if (!s.beeps) stopTones();
  }
  $view.querySelectorAll('[data-set]').forEach((el) => { el.onchange = () => { s[el.dataset.set] = el.checked; save(); drawSounds(); }; });
  $view.querySelectorAll('[name="endSound"]').forEach((el) => { el.onchange = () => { s.endSound = el.value; save(); }; });
  $view.querySelectorAll('[data-try]').forEach((b) => { b.onclick = () => tryEndSound(b.dataset.try); });
  drawSounds();
  $view.querySelectorAll('[data-num]').forEach((el) => { el.onchange = () => { s[el.dataset.num] = Math.max(0, +el.value || 0); save(); }; });
  $view.querySelectorAll('[data-sel]').forEach((el) => { el.onchange = () => { s[el.dataset.sel] = el.value; save(); }; });
  $view.querySelector('#exp').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }));
    a.download = `hellhang-backup-${dayKey(new Date())}.json`; a.click();
  };
  $view.querySelector('#imp').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { const data = JSON.parse(await f.text()); state = { ...defaults(), ...data, settings: { ...defaults().settings, ...data.settings } }; applyTheme(); save(); alert('Backup restored.'); render(); }
    catch { alert('That file is not a valid backup.'); }
  };
  $view.querySelector('#impHT').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { const ws = importHangTime(JSON.parse(await f.text())); state.workouts.push(...ws); save(); await alert(`Imported ${ws.length} workout${ws.length === 1 ? '' : 's'}.`); go('/'); }
    catch { alert('That file does not look like a HangTime export.'); }
  };
  $view.querySelector('#wipe').onclick = async () => { if (await confirm('Erase all workouts, boards and history on this device?')) { state = { ...defaults(), seeded: true }; applyTheme(); save(); render(); } };
});

/* ---------- global nav ---------- */
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-go]');
  if (t) { e.preventDefault(); go(t.dataset.go); }
});

startUpdates(drawUpdate);
// Ask the browser not to clear the training data when the phone runs low on space.
navigator.storage?.persist?.().catch(() => {});
if (!state.seeded) { try { state.workouts.push(...importHangTime(HANGTIME_SEED)); } catch (err) { console.error(err); } state.seeded = true; save(); }
// Board layout changed in v0.3: re-point holds that no longer exist, using the original HangTime numbers.
{
  const ob = getBoard('onsight'); const ids = new Set(ob.holds.map((h) => h.id));
  const byN = (n, side) => ob.holds.find((h) => h.n === n && (h.id.endsWith(side) || !/[LR]$/.test(h.id)))?.id || null;
  let changed = false;
  state.workouts.forEach((w) => w.exercises.forEach((e) => {
    if (e.board !== 'onsight') return;
    if (e.left && !ids.has(e.left)) { e.left = e.src ? byN(e.src.left, 'L') : ids.has(HOLD_ALIASES[e.left]) ? HOLD_ALIASES[e.left] : null; changed = true; }
    if (e.right && !ids.has(e.right)) { e.right = e.src ? byN(e.src.right, 'R') : ids.has(HOLD_ALIASES[e.right]?.replace(/L$/, 'R')) ? HOLD_ALIASES[e.right].replace(/L$/, 'R') : null; changed = true; }
  }));
  if (changed) save();
}
render();
