import "./style.css";
import "./paper.css";
import { drawPaper } from "./paper";
import type { ThrownDie, Tray } from "./dice/tray";
import { Dial } from "./dial";
import { Tip } from "./tip";
import { complete, loadCurrent, remove, saved, store } from "./roster";
import {
  bracketFor, BRACKETS, checksDue, cryptoDie, derived, DERIVED_NAMES, diceCount, emptyState, explain, finalValue, formula, KEYS,
  leftToTake, luckDue, MAX_AGE, MIN_AGE, minus, NAMES, rollChecks, rollDice, rolled, score,
  type Characteristic, type Explained, type Explanation, type Key,
} from "./rules";
import { fillCredit, spent } from "./skills";
import { unfinished } from "./sheet";
import { drawing, holdable, SkillsView } from "./skillsView";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = "", text = "") =>
  Object.assign(document.createElement(tag), { className, textContent: text });

// ---------- state ----------
let state = loadCurrent();
let busy = false;
/** Groups whose dice are still in the air; their values stay blank until they land. */
const inAir = new Set<string>();
const save = () => store(state);

// ---------- 2D dice, the resting form of the 3D ones ----------
const PIPS = ["", "4", "26", "246", "0268", "02468", "035268"];
function dieMark(value: number | null, look: ThrownDie["look"] = "d6") {
  const i = el("i", `die ${look}`);
  if (value === null) return i;
  if (look === "d6") {
    const dots = [...PIPS[value]].map((n) => `<circle cx="${5 + (+n % 3) * 5}" cy="${5 + Math.floor(+n / 3) * 5}" r="1.75"/>`).join("");
    i.innerHTML = `<svg viewBox="0 0 20 20">${dots}</svg>`;
  } else i.textContent = look === "tens" ? `${value}0` : `${value}`;
  return i;
}

// ---------- explanations ----------
const tip = new Tip((e: Explanation) => {
  const head = el("p", "tip-head"), list = el("ul");
  head.append(el("span", "", e.title), el("b", "", e.total));
  for (const line of e.lines) {
    const li = el("li"), what = el("span", "tip-what");
    if (line.dice) what.append(...line.dice.map((n) => dieMark(n)));
    what.append(line.label);
    li.append(el("b", "", line.amount), what);
    list.append(li);
  }
  return [head, ...(e.about ? [el("p", "tip-about", e.about)] : []), list, ...(e.note ? [el("p", "tip-note", e.note)] : [])];
});
/** Nothing to explain while dice are in the air. */
const why = (what: Explained) => () => (busy ? null : explain(state, what));

// ---------- static parts ----------
const cells = new Map(KEYS.map((key) => {
  const cell = el("button", "cell");
  cell.type = "button";
  const label = el("span", "label", NAMES[key]);
  const value = el("span", "value"), parts = el("span", "parts"), dice = el("span", "dice");
  cell.append(label, value, parts, dice);
  tip.attach(cell, why(key), { label: "Reroll", run: () => void rollKeys([key]) });
  $("grid").append(cell);
  return [key, { cell, value, parts, dice }] as const;
}));

const DERIVED = Object.keys(DERIVED_NAMES) as (keyof typeof DERIVED_NAMES)[];
const derivedOut = new Map(DERIVED.map((key) => {
  const box = el("button", "box"), value = el("b");
  box.type = "button";
  box.append(el("span", "", DERIVED_NAMES[key]), value);
  tip.attach(box, why(key));
  $("derived").append(box);
  return [key, value] as const;
}));
const skills = new SkillsView($("tabs"), $("rolls"), $("skills"), () => state, () => { save(); render(); }, tip, () => busy);

const mostToTake = (key: Characteristic) => Math.min(bracketFor(state.age).deduct, rolled(state, key) ?? 0);
const takers = new Map((["STR", "SIZ", "CON", "DEX"] as const).map((key) => {
  const box = el("div", "taker"), value = el("b"), off = el("span", "off"), foot = el("div");
  const less = el("button", "step", "−"), more = el("button", "step", "+");
  less.type = more.type = "button";
  less.ariaLabel = `Take 5 off ${NAMES[key]}`; more.ariaLabel = `Give 5 back to ${NAMES[key]}`;
  const take = (by: number) => {
    const now = state.taken[key] ?? 0;
    state.taken[key] = Math.max(0, Math.min(now + by, mostToTake(key), now + leftToTake(state)));
    save(); render();
  };
  holdable(less, () => take(5)); holdable(more, () => take(-5));
  foot.append(less, off, more);
  box.dataset.key = key;
  box.append(el("span", "", NAMES[key]), value, foot);
  $("takers").append(box);
  return [key, { box, value, off, less, more }] as const;
}));

const ageDial = new Dial($("age"), {
  min: MIN_AGE, max: MAX_AGE, label: "Age", marks: BRACKETS.map((b) => b.from).filter((n) => n > MIN_AGE),
  input: (age) => {
    if (busy) { void skip(); render(); return; }
    if (bracketFor(age) !== bracketFor(state.age)) { state.checks = []; state.taken = {}; }
    state.age = age;
    save(); render();
  },
  settled: () => void warm(),
});

// ---------- render ----------
const hiddenKey = (k: Key) => inAir.has(k) || (k === "EDU" && [...inAir].some((g) => g.startsWith("gain")));

function ageEffect() {
  const b = bracketFor(state.age), out: string[] = [];
  if (b.checks) out.push(`${b.checks} EDU check${b.checks > 1 ? "s" : ""}`);
  if (b.edu) out.push(`EDU −${b.edu}`);
  if (b.deduct) out.push(`−${b.deduct} from ${b.pool.join(", ").replace(/, (\w+)$/, " or $1")}`);
  if (b.app) out.push(`APP −${b.app}`);
  if (b.move) out.push(`Move −${b.move}`);
  if (b.bestLuck) out.push("best of two Luck rolls");
  return out.join(", ");
}

function renderDice(key: Key) {
  const box = cells.get(key)!.dice, first = state.rolls[key], flying = inAir.has(key);
  const row = (dice: number[] | undefined | null, worse: boolean) => {
    const r = el("span", worse ? "row worse" : "row");
    for (let i = 0; i < diceCount(key); i++) r.append(dieMark(dice && !flying ? dice[i] : null));
    return r;
  };
  const rows = [row(first, false)];
  if (key === "LUCK" && first && state.luck2 && bracketFor(state.age).bestLuck) {
    const second = score(key, state.luck2) > score(key, first);
    rows[0].classList.toggle("worse", second && !flying);
    rows.push(row(state.luck2, !second && !flying));
  }
  box.replaceChildren(...rows);
}

function render() {
  const b = bracketFor(state.age);
  for (const key of KEYS) {
    const c = cells.get(key)!, v = hiddenKey(key) ? null : finalValue(state, key), raw = rolled(state, key);
    c.value.textContent = v === null ? "" : `${v}`;
    c.cell.classList.toggle("blank", v === null);
    const changed = v !== null && key !== "LUCK" && raw !== v;
    c.parts.replaceChildren(...(v === null ? [document.createTextNode(formula(key))]
      : key === "LUCK" ? [] : [el("span", "", `½ ${Math.floor(v / 2)}`), el("span", "", `⅕ ${Math.floor(v / 5)}`), ...(changed ? [el("s", "", `${raw}`)] : [])]));
    c.cell.setAttribute("aria-label", v === null ? `Roll ${NAMES[key]}, ${formula(key)}`
      : `${NAMES[key]} ${v}${changed ? `, rolled ${raw}` : ""}`);
    renderDice(key);
  }

  $("age-out").textContent = `${state.age}`;
  const effect = ageEffect();
  $("age-effect").textContent = effect || "No changes at this age";
  ageDial.set(state.age, `${state.age}${effect ? `, ${effect}` : ""}`);
  const due = checksDue(state), luck = luckDue(state);
  $("age-roll").hidden = busy || !(due || luck);
  $("age-roll").textContent = due ? `Roll ${due} EDU check${due > 1 ? "s" : ""}` : "Roll second Luck";

  $("checks").replaceChildren(...state.checks.map((c, i) => {
    const li = el("li"), flying = inAir.has(`check${i}`), gaining = inAir.has(`gain${i}`);
    const pair = el("span", "pair");
    pair.append(dieMark(flying ? null : Math.floor(c.roll / 10) % 10, "tens"), dieMark(flying ? null : c.roll % 10, "d10"));
    li.append(pair);
    if (!flying) li.append(el("span", "", c.gain === null ? `${c.roll}, not over ${c.against}` : `${c.roll} beats ${c.against}`));
    if (c.gain !== null && !flying) {
      li.append(dieMark(gaining ? null : c.gain % 10, "d10"));
      if (!gaining) li.append(el("strong", "", `+${c.gain}`));
    }
    return li;
  }));

  const poolRolled = b.deduct > 0 && b.pool.every((k) => state.rolls[k] && !inAir.has(k));
  $("taking").hidden = !poolRolled;
  if (poolRolled) {
    const left = leftToTake(state);
    $("taking-left").textContent = left ? `${left} point${left > 1 ? "s" : ""} still to take off` : "All points taken off";
    $("taking-left").classList.toggle("due", left > 0);
    for (const [key, t] of takers) {
      const n = state.taken[key] ?? 0;
      t.box.hidden = !b.pool.includes(key);
      t.value.textContent = `${finalValue(state, key)}`;
      t.off.textContent = n ? `−${n}` : "";
      t.less.disabled = !left || n >= mostToTake(key); t.more.disabled = !n;
    }
  }

  const d = derived(state), flying = inAir.size > 0;
  const show = (v: number | string | null) => (v === null || flying ? "" : typeof v === "number" ? minus(v) : v);
  for (const key of DERIVED) derivedOut.get(key)!.textContent = show(d[key]);
  skills.render();

  const name = $<HTMLInputElement>("name");
  if (name.value !== state.name) name.value = state.name;
  const art = $("job-art");
  if (art.dataset.job !== state.occupation) {
    art.dataset.job = state.occupation;
    art.hidden = !state.occupation;
    art.replaceChildren(...(state.occupation ? drawing(state.occupation).childNodes : []));
  }
  $<HTMLButtonElement>("save").disabled = busy || !!state.id || !complete(state);
  $("save").textContent = state.id ? "Saved" : "Save";
  $<HTMLButtonElement>("open").disabled = busy || saved().length === 0;
  $("roll").textContent = busy ? "Skip" : "Roll investigator";
}

// ---------- rolling ----------
const calm = matchMedia("(prefers-reduced-motion: reduce)");
let tray: Promise<Tray | null> | null = null;
let skipping = false;
function getTray() {
  return (tray ??= (async () => {
    try {
      const { Tray } = await import("./dice/tray");
      await document.fonts.load('600 40px "Libre Franklin Variable"', "0123456789");
      return new Tray($<HTMLCanvasElement>("tray"), matchMedia("(prefers-color-scheme: dark)"));
    } catch (error) {
      console.warn("3D dice unavailable, showing results directly", error);
      return null;
    }
  })());
}
/** Dice in the big first throw: everything but Education. */
const allDice = () => KEYS.reduce((n, k) => n + (k === "EDU" ? 0 : diceCount(k)), 0) + (bracketFor(state.age).bestLuck ? diceCount("LUCK") : 0);
const warm = async () => { if (!calm.matches) (await getTray())?.warm(allDice()); };

/** Throws dice for values already in `state`; the slots must exist before the throw. */
async function toss(groups: string[], dice: () => ThrownDie[]) {
  groups.forEach((g) => inAir.add(g));
  render();
  const land = (g: string) => { inAir.delete(g); render(); };
  const t = calm.matches || skipping ? null : await getTray();
  try {
    // Skip may have been pressed while the dice were loading.
    if (t && !skipping) await t.throw(dice(), land);
  } finally { groups.forEach((g) => inAir.delete(g)); render(); }
}

const slots = (parent: Element, selector: string) => [...parent.querySelectorAll<HTMLElement>(selector)];

function keyDice(keys: Key[]): ThrownDie[] {
  return keys.flatMap((key) => {
    const faces = [...state.rolls[key]!, ...(key === "LUCK" && bracketFor(state.age).bestLuck ? state.luck2 ?? [] : [])];
    const at = slots(cells.get(key)!.dice, ".die");
    return faces.map((face, i): ThrownDie => ({ look: "d6", face, slot: at[i], group: key }));
  });
}

async function ageRolls() {
  if (luckDue(state)) {
    state.luck2 = rollDice("LUCK", cryptoDie);
    save();
    await toss(["LUCK"], () => keyDice(["LUCK"]));
  }
  const due = checksDue(state);
  if (!due) return;
  // Points age removes from EDU never coincide with checks, so this is the value to beat.
  state.checks = rollChecks(finalValue({ ...state, checks: [] }, "EDU")!, due, cryptoDie);
  save();
  const gains = state.checks.flatMap((c, i) => (c.gain === null ? [] : [i]));
  gains.forEach((i) => inAir.add(`gain${i}`));
  const row = (i: number) => $("checks").children[i];
  await toss(state.checks.map((_, i) => `check${i}`), () => state.checks.flatMap((c, i): ThrownDie[] => {
    const [tens, ones] = slots(row(i), ".pair .die");
    return [{ look: "tens", face: Math.floor(c.roll / 10) % 10, slot: tens, group: `check${i}` },
      { look: "d10", face: c.roll % 10, slot: ones, group: `check${i}` }];
  }));
  if (gains.length) await toss(gains.map((i) => `gain${i}`), () => gains.map((i): ThrownDie =>
    ({ look: "d10", face: state.checks[i].gain! % 10, slot: slots(row(i), ":scope > .die")[0], group: `gain${i}` })));
}

async function run(work: () => Promise<void>) {
  if (busy) return skip();
  busy = true; skipping = false;
  tip.close();
  try { await work(); } finally {
    busy = false; skipping = false; inAir.clear();
    if (complete(state)) fillCredit(state);
    save(); render(); void warm();
  }
}
async function skip() {
  skipping = true;
  if (tray) (await tray)?.skip();
}

function rollKeys(keys: Key[]) {
  return run(async () => {
    for (const key of keys) {
      state.rolls[key] = rollDice(key, cryptoDie);
      if (key === "EDU") state.checks = [];
      if (key === "LUCK") state.luck2 = bracketFor(state.age).bestLuck ? rollDice(key, cryptoDie) : null;
      if (key !== "LUCK") delete state.taken[key as Characteristic];
    }
    save();
    // Education is thrown on its own, straight before the checks that build on it.
    const rest = keys.filter((k) => k !== "EDU"), edu = keys.filter((k) => k === "EDU");
    edu.forEach((k) => inAir.add(k));
    if (rest.length) await toss(rest, () => keyDice(rest));
    if (edu.length) { await toss(edu, () => keyDice(edu)); await ageRolls(); }
    $("live").textContent = keys.map((k) => `${NAMES[k]} ${finalValue(state, k)}`).join(", ");
  });
}

// ---------- saving and opening ----------
let toasted = 0;
function toast(text: string) {
  $("toast").textContent = text; $("toast").hidden = false;
  clearTimeout(toasted);
  toasted = window.setTimeout(() => { $("toast").hidden = true; }, 3500);
}
function keep() {
  state.id = crypto.randomUUID();
  if (save()) toast("Saved. Changes from here on are kept too.");
  else { state.id = null; toast("This browser is not letting the app save."); }
  render();
}
/** Spent points are real work: offer to save them before the sheet is replaced. */
function replacing(next: () => void) {
  if (state.id || !spent(state)) return next();
  const dialog = $<HTMLDialogElement>("unsaved");
  $("unsaved-title").textContent = `Save ${state.name.trim() || "this investigator"} first?`;
  dialog.onclose = () => {
    if (dialog.returnValue === "save") keep();
    if (dialog.returnValue === "save" || dialog.returnValue === "discard") next();
  };
  dialog.returnValue = "";
  dialog.showModal();
}
function rollNew() {
  if (busy) return skip();
  replacing(() => {
    // A saved investigator stays as it is; the next one starts on a fresh sheet.
    state = state.id ? { ...emptyState(), age: state.age } : { ...state, points: { job: {}, own: {} } };
    void rollKeys([...KEYS]);
  });
}
function drawRoster() {
  const list = saved();
  $("roster").replaceChildren(...list.map((s) => {
    const li = el("li"), open = el("button", "pick"), drop = el("button", "minor", "Delete");
    open.type = drop.type = "button";
    open.append(el("b", "", s.name.trim() || "Unnamed investigator"), el("span", "", [s.occupation, `aged ${s.age}`].filter(Boolean).join(", ")));
    if (s.id === state.id) open.setAttribute("aria-current", "true");
    open.onclick = () => {
      $<HTMLDialogElement>("saved").close();
      if (s.id !== state.id) replacing(() => { state = s; save(); render(); skills.go("rolls"); scrollTo(0, 0); void warm(); });
    };
    drop.setAttribute("aria-label", `Delete ${s.name.trim() || "unnamed investigator"}`);
    drop.onclick = () => {
      if (drop.textContent === "Delete") { drop.textContent = "Really?"; drop.classList.add("sure"); return; }
      remove(s.id!);
      if (state.id === s.id) { state.id = null; save(); } // still on the sheet, just not saved
      render();
      if (saved().length) drawRoster(); else $<HTMLDialogElement>("saved").close();
    };
    drop.onblur = () => { drop.textContent = "Delete"; drop.classList.remove("sure"); };
    li.append(open, drop);
    return li;
  }));
}
for (const d of document.querySelectorAll("dialog")) d.addEventListener("click", (e) => { if (e.target === d) d.close(""); });

// ---------- the full sheet ----------
const PAGE = 794;
let near = false, sheetTop = 0;
function fit() {
  const whole = Math.min(1.25, (document.documentElement.clientWidth - 24) / PAGE);
  $("paper-zoom").hidden = whole >= 1;
  $("paper-zoom").textContent = near ? "Whole page" : "Zoom in";
  const zoom = near && whole < 1 ? 1.1 : whole;
  $("pages").style.setProperty("--zoom", `${zoom}`);
  return zoom;
}
/** Zooms between the whole page and reading size, keeping the tapped spot in place. */
function zoomAt(x: number, y: number) {
  if ($("paper-zoom").hidden) return;
  const before = $("pages").getBoundingClientRect(), old = fit();
  const px = (x - before.left) / old, py = (y - before.top) / old;
  near = !near;
  const now = fit(), after = $("pages").getBoundingClientRect();
  $("paper-scroll").scrollLeft += after.left + px * now - x;
  scrollBy(0, after.top + py * now - y);
}
/** It has its own history entry, so the phone's back button leaves it. */
function paper() {
  const on = !!history.state?.paper, was = !$("paper").hidden;
  if (on === was) return;
  if (on) {
    sheetTop = scrollY; near = false; $("toast").hidden = true;
    $("pages").innerHTML = drawPaper(state);
    const left = unfinished(state);
    $("paper-note").textContent = left.length ? `Not finished: ${left.join(", ")}.` : "";
  }
  document.querySelector("main")!.hidden = on; $("paper").hidden = !on;
  document.title = on && state.name.trim() ? `${state.name.trim()}, investigator` : title; // names the PDF
  if (on) fit();
  scrollTo(0, on ? 0 : sheetTop);
}
const title = document.title;
addEventListener("popstate", paper);
$("paper-back").onclick = () => history.back();
$("paper-print").onclick = () => print();
$("paper-zoom").onclick = () => zoomAt(innerWidth / 2, innerHeight / 3);
$("pages").onclick = (e) => zoomAt(e.clientX, e.clientY);

// ---------- events ----------
$("roll").onclick = rollNew;
const menu = $("menu");
menu.addEventListener("beforetoggle", () => {
  const at = $("more").getBoundingClientRect();
  menu.style.top = `${at.bottom + 4}px`; menu.style.right = `${document.documentElement.clientWidth - at.right}px`;
});
menu.addEventListener("click", () => menu.hidePopover());
$("save").onclick = () => { keep(); if (state.id && !state.name.trim()) $("name").focus(); };
$("open").onclick = () => { drawRoster(); $<HTMLDialogElement>("saved").showModal(); };
$("full").onclick = () => { history.pushState({ paper: true }, ""); paper(); };
$("age-roll").onclick = () => run(ageRolls);
$("tray").onclick = () => skip();
$<HTMLInputElement>("name").oninput = (e) => { state.name = (e.target as HTMLInputElement).value; save(); };

let resized = 0;
addEventListener("resize", () => { clearTimeout(resized); resized = window.setTimeout(warm, 300); if (!$("paper").hidden) fit(); });

render();
paper();
// Load the 3D dice once the sheet is on screen, so the first throw is instant too.
setTimeout(warm, 60);
