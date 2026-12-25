import { bracketFor, derived, emptyState, KEYS, MAX_AGE, MIN_AGE, type State } from "./rules";
import { CUSTOM, fillCredit, JOBS } from "./skills";

const CURRENT = "investigator", SAVED = "investigators";

const counts = (r: unknown) => Object.fromEntries(Object.entries((r ?? {}) as Record<string, unknown>)
  .filter((e): e is [string, number] => Number.isInteger(e[1]) && (e[1] as number) > 0));

/** Accepts anything a past version stored and fills in what is missing. */
function revive(raw: Partial<State>): State {
  const blank = emptyState(), s = { ...blank, ...raw };
  s.age = Math.min(MAX_AGE, Math.max(MIN_AGE, Math.round(Number(s.age)) || blank.age));
  if (!(s.occupation in JOBS) && s.occupation !== CUSTOM) s.occupation = "";
  s.points = { job: s.occupation ? counts(raw.points?.job) : {}, own: counts(raw.points?.own) };
  s.checks = s.checks.slice(0, bracketFor(s.age).checks);
  derived(s); // throws if the shape is unusable
  if (complete(s)) fillCredit(s);
  return s;
}
function read<T>(key: string, fallback: T): T {
  try { return JSON.parse(localStorage.getItem(key) ?? "") as T; } catch { return fallback; }
}
function write(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
}

export function loadCurrent(): State {
  try { return revive(read<Partial<State>>(CURRENT, {})); } catch { return emptyState(); }
}
export function saved(): State[] {
  const list = read<Partial<State>[]>(SAVED, []);
  return (Array.isArray(list) ? list : []).flatMap((raw) => { try { return raw.id ? [revive(raw)] : []; } catch { return []; } });
}
/** Keeps the sheet across reloads; once saved, its roster entry follows every change. */
export function store(s: State): boolean {
  const ok = write(CURRENT, s);
  if (!s.id) return ok;
  const list = saved(), at = list.findIndex((o) => o.id === s.id);
  if (at < 0) list.unshift(s); else list[at] = s;
  return write(SAVED, list) && ok;
}
export const remove = (id: string) => write(SAVED, saved().filter((s) => s.id !== id));
export const complete = (s: State) => KEYS.every((k) => s.rolls[k]);
