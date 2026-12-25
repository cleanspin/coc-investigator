/** Call of Cthulhu 7th edition investigator creation. Pure logic, no DOM. */

export const CHARACTERISTICS = ["STR", "DEX", "POW", "CON", "APP", "EDU", "SIZ", "INT"] as const;
export type Characteristic = (typeof CHARACTERISTICS)[number];
/** Printed in the same 3 by 3 order as the official sheet, with Luck last. */
export const KEYS = [...CHARACTERISTICS, "LUCK"] as const;
export type Key = (typeof KEYS)[number];

export const NAMES: Record<Key, string> = {
  STR: "Strength", DEX: "Dexterity", POW: "Power", CON: "Constitution", APP: "Appearance",
  EDU: "Education", SIZ: "Size", INT: "Intelligence", LUCK: "Luck",
};

const TWO_D6_PLUS_6: readonly Key[] = ["SIZ", "INT", "EDU"];
export const diceCount = (key: Key) => (TWO_D6_PLUS_6.includes(key) ? 2 : 3);
export const formula = (key: Key) => (diceCount(key) === 2 ? "(2D6+6)×5" : "3D6×5");
export const score = (key: Key, dice: number[]) =>
  (dice.reduce((a, b) => a + b, 0) + (diceCount(key) === 2 ? 6 : 0)) * 5;

export const MIN_AGE = 15;
export const MAX_AGE = 89;

export interface Bracket {
  from: number;
  checks: number;
  /** Points to remove, split freely between `pool`. */
  deduct: number;
  pool: Characteristic[];
  app: number;
  edu: number;
  move: number;
  bestLuck: boolean;
}

const physical: Characteristic[] = ["STR", "CON", "DEX"];
const bracket = (from: number, checks: number, deduct: number, app: number, move: number): Bracket =>
  ({ from, checks, deduct, pool: physical, app, edu: 0, move, bestLuck: false });

const BRACKETS: Bracket[] = [
  { from: 15, checks: 0, deduct: 5, pool: ["STR", "SIZ"], app: 0, edu: 5, move: 0, bestLuck: true },
  bracket(20, 1, 0, 0, 0),
  bracket(40, 2, 5, 5, 1),
  bracket(50, 3, 10, 10, 2),
  bracket(60, 4, 20, 15, 3),
  bracket(70, 4, 40, 20, 4),
  bracket(80, 4, 80, 25, 5),
];
export const bracketFor = (age: number) => BRACKETS.findLast((b) => age >= b.from) ?? BRACKETS[0];

/** One EDU improvement check. `gain` is null when the roll did not beat EDU. */
export interface Check { roll: number; against: number; gain: number | null }

export interface State {
  name: string;
  age: number;
  rolls: Partial<Record<Key, number[]>>;
  /** Second Luck roll, only used by investigators under 20. */
  luck2: number[] | null;
  checks: Check[];
  taken: Partial<Record<Characteristic, number>>;
  occupation: Occupation;
}

export const emptyState = (): State =>
  ({ name: "", age: 28, rolls: {}, luck2: null, checks: [], taken: {}, occupation: "EDU" });

export type Rng = (sides: number) => number;

/** Unbiased die from the platform CSPRNG (rejection sampling). */
export const cryptoDie: Rng = (sides) => {
  const limit = Math.floor(2 ** 32 / sides) * sides;
  const buf = new Uint32Array(1);
  do crypto.getRandomValues(buf); while (buf[0] >= limit);
  return (buf[0] % sides) + 1;
};

export const rollDice = (key: Key, die: Rng) => Array.from({ length: diceCount(key) }, () => die(6));

/** Checks are made in order: a gain raises the target for the next one. EDU caps at 99. */
export function rollChecks(edu: number, count: number, die: Rng): Check[] {
  const out: Check[] = [];
  for (let i = 0; i < count; i++) {
    const roll = die(100);
    const gain = roll > edu ? die(10) : null;
    out.push({ roll, against: edu, gain });
    edu = Math.min(99, edu + (gain ?? 0));
  }
  return out;
}

export const rolled = (s: State, key: Key) => {
  const dice = s.rolls[key];
  return dice ? score(key, dice) : null;
};

/** Value after age effects, or null if not rolled yet. */
export function finalValue(s: State, key: Key): number | null {
  const raw = rolled(s, key);
  if (raw === null) return null;
  const b = bracketFor(s.age);
  if (key === "LUCK") return b.bestLuck && s.luck2 ? Math.max(raw, score("LUCK", s.luck2)) : raw;
  let v = raw;
  if (key === "EDU") {
    v -= b.edu;
    for (const c of s.checks) v = Math.min(99, v + (c.gain ?? 0));
  }
  if (key === "APP") v -= b.app;
  if (b.pool.includes(key)) v -= s.taken[key] ?? 0;
  return Math.max(0, v);
}

/** Points age still has to remove. Never asks for more than the characteristics hold. */
export function leftToTake(s: State): number {
  const b = bracketFor(s.age);
  const available = b.pool.reduce((n, k) => n + (rolled(s, k) ?? 0), 0);
  const taken = b.pool.reduce((n, k) => n + (s.taken[k] ?? 0), 0);
  return Math.min(b.deduct, available) - taken;
}

export const checksDue = (s: State) =>
  s.rolls.EDU ? Math.max(0, bracketFor(s.age).checks - s.checks.length) : 0;
export const luckDue = (s: State) => bracketFor(s.age).bestLuck && !!s.rolls.LUCK && !s.luck2;

export function damageBonus(total: number): { bonus: string; build: number } {
  if (total <= 64) return { bonus: "−2", build: -2 };
  if (total <= 84) return { bonus: "−1", build: -1 };
  if (total <= 124) return { bonus: "None", build: 0 };
  if (total <= 164) return { bonus: "+1D4", build: 1 };
  return { bonus: "+1D6", build: 2 };
}

export function movement(str: number, dex: number, siz: number, age: number): number {
  const base = str < siz && dex < siz ? 7 : str > siz && dex > siz ? 9 : 8;
  return Math.max(0, base - bracketFor(age).move);
}

export const OCCUPATIONS = {
  EDU: "EDU×4", APP: "EDU×2 + APP×2", DEX: "EDU×2 + DEX×2", POW: "EDU×2 + POW×2", STR: "EDU×2 + STR×2",
} as const;
export type Occupation = keyof typeof OCCUPATIONS;

export function derived(s: State) {
  const v = (k: Key) => finalValue(s, k);
  const [str, dex, pow, con, edu, siz, int, other] =
    [v("STR"), v("DEX"), v("POW"), v("CON"), v("EDU"), v("SIZ"), v("INT"), v(s.occupation)];
  const frame = str !== null && siz !== null ? damageBonus(str + siz) : null;
  return {
    hp: con !== null && siz !== null ? Math.floor((con + siz) / 10) : null,
    mp: pow !== null ? Math.floor(pow / 5) : null,
    san: pow,
    move: str !== null && dex !== null && siz !== null ? movement(str, dex, siz, s.age) : null,
    bonus: frame?.bonus ?? null,
    build: frame?.build ?? null,
    occupation: edu !== null && other !== null ? edu * 2 + other * 2 : null,
    interest: int !== null ? int * 2 : null,
  };
}

// ---------- where each value comes from ----------
export const DERIVED_NAMES = {
  hp: "Hit points", mp: "Magic points", san: "Sanity", move: "Move", bonus: "Damage bonus", build: "Build",
} as const;
export type Explained = Key | keyof typeof DERIVED_NAMES | "occupation" | "interest";
export interface Line { amount: string; label: string; dice?: number[] }
export interface Explanation { title: string; total: string; lines: Line[]; note?: string }

export const minus = (n: number) => (n < 0 ? `−${-n}` : `${n}`);
const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0");

function explainRolled(s: State, key: Key, total: number): Explanation {
  const b = bracketFor(s.age), title = NAMES[key];
  const how = diceCount(key) === 2 ? "+ 6, ×5" : "×5";
  const roll = (dice: number[]): Line => ({ amount: `${score(key, dice)}`, label: how, dice });
  const first = s.rolls[key]!;
  if (key === "LUCK") {
    const two = b.bestLuck && s.luck2;
    return { title, total: `${total}`, lines: two ? [roll(first), roll(s.luck2!)] : [roll(first)],
      note: two ? "Under 20, you roll twice and keep the better." : undefined };
  }
  const lines = [roll(first)];
  let value = score(key, first);
  /** Records what a step really changed, so the lines always add up to the total. */
  const step = (next: number, label: string) => { lines.push({ amount: signed(next - value), label }); value = next; };
  if (key === "EDU") {
    if (b.edu) step(Math.max(0, value - b.edu), "Under 20");
    for (const c of s.checks) step(Math.min(99, value + (c.gain ?? 0)),
      c.gain === null ? `EDU check: ${c.roll}, not over ${c.against}` : `EDU check: ${c.roll} beats ${c.against}`);
  }
  if (key === "APP" && b.app) step(Math.max(0, value - b.app), `Aged ${b.from} or over`);
  const taken = b.pool.includes(key) ? s.taken[key] ?? 0 : 0;
  if (taken) step(Math.max(0, value - taken), "Taken off for age");
  return { title, total: `${total}`, lines, note: `Hard success at ${Math.floor(total / 2)}, extreme at ${Math.floor(total / 5)}.` };
}

/** How a value was reached, or null while something it depends on is unrolled. */
export function explain(s: State, what: Explained): Explanation | null {
  if ((KEYS as readonly string[]).includes(what)) {
    const total = finalValue(s, what as Key);
    return total === null ? null : explainRolled(s, what as Key, total);
  }
  const d = derived(s), v = (k: Key) => finalValue(s, k)!;
  const total = d[what as keyof typeof d];
  if (total === null) return null;
  const result = (title: string, lines: Line[], note?: string): Explanation =>
    ({ title, total: typeof total === "number" ? minus(total) : total, lines, note });
  const part = (k: Key, times = 1, plus = false): Line =>
    ({ amount: `${plus ? "+" : ""}${v(k) * times}`, label: times === 1 ? NAMES[k] : `${NAMES[k]} ${v(k)} ×${times}` });
  switch (what) {
    case "hp": return result(DERIVED_NAMES.hp, [part("CON"), part("SIZ", 1, true), { amount: "÷10", label: "Rounded down" }]);
    case "mp": return result(DERIVED_NAMES.mp, [part("POW"), { amount: "÷5", label: "Rounded down" }]);
    case "san": return result(DERIVED_NAMES.san, [part("POW")], "Starting Sanity equals Power.");
    case "move": {
      const base = movement(v("STR"), v("DEX"), v("SIZ"), 20), age = bracketFor(s.age);
      const why = { 7: "STR and DEX both below SIZ", 8: "Neither both above nor both below SIZ", 9: "STR and DEX both above SIZ" }[base]!;
      return result(DERIVED_NAMES.move, [{ amount: `${base}`, label: why }, ...(age.move ? [{ amount: `−${age.move}`, label: `Aged ${age.from} or over` }] : [])],
        `STR ${v("STR")}, DEX ${v("DEX")}, SIZ ${v("SIZ")}.`);
    }
    case "bonus": case "build": {
      const sum = v("STR") + v("SIZ");
      const band = sum <= 64 ? "64 or less" : sum <= 84 ? "65 to 84" : sum <= 124 ? "85 to 124" : sum <= 164 ? "125 to 164" : "165 to 204";
      return result(DERIVED_NAMES[what], [part("STR"), part("SIZ", 1, true)], `${sum} is in the ${band} band: damage bonus ${d.bonus === "None" ? "none" : d.bonus}, Build ${minus(d.build!)}.`);
    }
    case "occupation": return result("Occupation points", s.occupation === "EDU" ? [part("EDU", 4)] : [part("EDU", 2), part(s.occupation, 2, true)], "To spend on your occupation's skills.");
    default: return result("Personal interest points", [part("INT", 2)], "To spend on any skills except Cthulhu Mythos.");
  }
}
