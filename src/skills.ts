/** Occupations, skills and how points are spent on them. Pure logic, no DOM. */
import { ABOUT, FAMILY_ABOUT } from "./about";
import { finalValue, minus, NAMES, type Characteristic, type Explanation, type Key, type State } from "./rules";

const BASES: Record<string, number> = {
  Accounting: 5, Anthropology: 1, Appraise: 5, Archaeology: 1, Charm: 15, Climb: 20, Disguise: 5, "Drive Auto": 20,
  "Electrical Repair": 10, "Fast Talk": 5, "First Aid": 30, History: 5, Intimidate: 15, Jump: 20, Law: 5, "Library Use": 20,
  Listen: 20, Locksmith: 1, "Mechanical Repair": 10, Medicine: 1, "Natural World": 10, Navigate: 10, Occult: 5,
  "Operate Heavy Machinery": 1, Persuade: 10, Psychoanalysis: 1, Psychology: 10, Ride: 5, "Sleight of Hand": 10,
  "Spot Hidden": 25, Stealth: 20, Swim: 20, Throw: 20, Track: 10,
};
export const DODGE = "Dodge", OWN_LANGUAGE = "Language (Own)", CREDIT = "Credit Rating";

/** Skills that are always bought as a speciality, such as Science (Biology). */
interface Family { base: number; open: boolean; known: Record<string, number | null> }
const names = (list: string) => Object.fromEntries(list.split(", ").map((n) => [n, null]));
export const FAMILIES: Record<string, Family> = {
  "Art/Craft": { base: 5, open: true, known: names("Acting, Carpentry, Cooking, Farming, Fine Art, Forgery, Instrument, Literature, Photography, Singing, Technical Drawing") },
  Fighting: { base: 25, open: false, known: { Brawl: 25, Axe: 15, Chainsaw: 10, Flail: 10, Garrote: 15, Spear: 20, Sword: 20, Whip: 5 } },
  Firearms: { base: 20, open: false, known: { Handgun: 20, "Rifle/Shotgun": 25, Bow: 15, "Submachine Gun": 15, "Machine Gun": 10, "Heavy Weapons": 10, Flamethrower: 10 } },
  Language: { base: 1, open: true, known: names("Arabic, Chinese, French, German, Greek, Italian, Latin, Portuguese, Russian, Spanish") },
  Pilot: { base: 1, open: true, known: names("Aircraft, Boat, Dirigible") },
  Science: { base: 1, open: true, known: { ...names("Astronomy, Biology, Botany, Chemistry, Cryptography, Engineering, Forensics, Geology"), Mathematics: 10, ...names("Meteorology, Pharmacy, Physics, Zoology") } },
  Survival: { base: 10, open: true, known: names("Arctic, Desert, Forest, Mountain, Sea") },
};
export const speciality = (family: string, name: string) => `${family} (${name})`;
export const familyOf = (id: string) => { const m = /^(.+?) \((.+)\)$/.exec(id); return m && m[1] in FAMILIES ? { family: m[1], name: m[2] } : null; };

/** Always listed for personal interest; other specialities are added when wanted. */
export const LISTED = [...Object.keys(BASES), DODGE, OWN_LANGUAGE, "Fighting (Brawl)", "Firearms (Handgun)", "Firearms (Rifle/Shotgun)"].sort();
export const isSkill = (id: string) => LISTED.includes(id) || id === CREDIT || familyOf(id) !== null;

/** Null while the characteristic it rests on is unrolled. */
export function baseOf(s: State, id: string): number | null {
  if (id === CREDIT) return 0;
  if (id === OWN_LANGUAGE) return finalValue(s, "EDU");
  if (id === DODGE) { const dex = finalValue(s, "DEX"); return dex === null ? null : Math.floor(dex / 2); }
  if (id in BASES) return BASES[id];
  const f = familyOf(id);
  return f ? FAMILIES[f.family].known[f.name] ?? FAMILIES[f.family].base : 0;
}

// ---------- occupations ----------
/** A fixed skill, or a choice between skills and whole families ("Science:*"). */
export type Slot = string | { label: string; from: string[] };
export interface Job {
  /** Added to EDU×2, best one counts. Empty means EDU×4. */
  best: Characteristic[];
  credit: [number, number];
  slots: Slot[];
}
const fam = (family: string, label: string): Slot => ({ label, from: [`${family}:*`] });
const art = fam("Art/Craft", "Any art or craft"), tongue = fam("Language", "Another language"), gun = fam("Firearms", "Firearms"),
  survival = fam("Survival", "Survival"), fight = fam("Fighting", "Fighting");
const social: Slot = { label: "A social skill", from: ["Charm", "Fast Talk", "Intimidate", "Persuade"] };
const any: Slot = { label: "Any skill", from: [...LISTED.filter((id) => !familyOf(id) || id === OWN_LANGUAGE), ...Object.keys(FAMILIES).map((f) => `${f}:*`)] };
const either = (...from: string[]): Slot => ({ label: from.map((f) => f.replace(":*", "")).join(" or "), from });
const times = (n: number, slot: Slot): Slot[] => Array(n).fill(slot);
const crime: Slot = { label: "A criminal speciality", from: ["Appraise", "Disguise", "Fighting:*", "Firearms:*", "Locksmith", "Mechanical Repair", "Sleight of Hand"] };
const drill: Slot = either("First Aid", "Mechanical Repair", "Language:*");
const job = (best: string, low: number, high: number, ...slots: Slot[]): Job =>
  ({ best: best ? (best.split(" ") as Characteristic[]) : [], credit: [low, high], slots });

export const JOBS: Record<string, Job> = {
  Antiquarian: job("", 30, 70, "Appraise", art, "History", "Library Use", tongue, social, "Spot Hidden", any),
  Archaeologist: job("", 10, 40, "Appraise", "Archaeology", "History", tongue, "Library Use", "Spot Hidden", "Mechanical Repair", either("Navigate", "Science:*")),
  Artist: job("POW DEX", 9, 50, art, either("History", "Natural World"), social, tongue, "Psychology", "Spot Hidden", ...times(2, any)),
  Athlete: job("DEX STR", 9, 70, "Climb", "Jump", "Fighting (Brawl)", "Ride", social, "Swim", "Throw", any),
  Author: job("", 9, 30, "Art/Craft (Literature)", "History", "Library Use", either("Natural World", "Occult"), tongue, OWN_LANGUAGE, "Psychology", any),
  Clergy: job("", 9, 60, "Accounting", "History", "Library Use", "Listen", tongue, social, "Psychology", any),
  Criminal: job("DEX STR", 5, 65, social, "Psychology", "Spot Hidden", "Stealth", ...times(4, crime)),
  Dilettante: job("APP", 50, 99, art, gun, tongue, "Ride", social, ...times(3, any)),
  "Doctor of Medicine": job("", 30, 80, "First Aid", "Medicine", "Language (Latin)", "Psychology", "Science (Biology)", "Science (Pharmacy)", ...times(2, any)),
  Drifter: job("APP DEX STR", 0, 5, "Climb", "Jump", "Listen", "Navigate", social, "Stealth", ...times(2, any)),
  Engineer: job("", 30, 60, "Art/Craft (Technical Drawing)", "Electrical Repair", "Library Use", "Mechanical Repair", "Operate Heavy Machinery", "Science (Engineering)", "Science (Physics)", any),
  Entertainer: job("APP", 9, 70, "Art/Craft (Acting)", "Disguise", ...times(2, social), "Listen", "Psychology", ...times(2, any)),
  Explorer: job("APP DEX STR", 55, 80, either("Climb", "Swim"), gun, "History", "Jump", "Natural World", "Navigate", tongue, survival),
  Farmer: job("DEX STR", 9, 30, "Art/Craft (Farming)", "Drive Auto", social, "Mechanical Repair", "Natural World", "Operate Heavy Machinery", "Track", any),
  Journalist: job("", 9, 30, "Art/Craft (Photography)", "History", "Library Use", OWN_LANGUAGE, social, "Psychology", ...times(2, any)),
  Lawyer: job("", 30, 80, "Accounting", "Law", "Library Use", ...times(2, social), "Psychology", ...times(2, any)),
  Librarian: job("", 9, 35, "Accounting", "Library Use", tongue, OWN_LANGUAGE, ...times(4, any)),
  "Military Officer": job("DEX STR", 20, 70, "Accounting", gun, "Navigate", "Psychology", survival, ...times(2, social), any),
  Missionary: job("", 0, 30, art, "First Aid", "Mechanical Repair", "Medicine", "Natural World", social, ...times(2, any)),
  Musician: job("DEX POW", 9, 30, "Art/Craft (Instrument)", social, "Listen", "Psychology", ...times(4, any)),
  Nurse: job("", 9, 30, "First Aid", "Listen", "Medicine", social, "Psychology", "Science (Biology)", "Science (Chemistry)", "Spot Hidden"),
  Parapsychologist: job("", 9, 30, "Anthropology", "Art/Craft (Photography)", "History", "Library Use", "Occult", tongue, "Psychology", any),
  Pilot: job("DEX", 20, 70, "Electrical Repair", "Mechanical Repair", "Navigate", "Operate Heavy Machinery", "Pilot (Aircraft)", "Science (Astronomy)", ...times(2, any)),
  "Police Detective": job("DEX STR", 20, 50, either("Art/Craft (Acting)", "Disguise"), gun, "Law", "Listen", social, "Psychology", "Spot Hidden", any),
  "Police Officer": job("DEX STR", 9, 30, "Fighting (Brawl)", gun, "First Aid", social, "Law", "Psychology", "Spot Hidden", either("Drive Auto", "Ride")),
  "Private Investigator": job("DEX STR", 9, 30, "Art/Craft (Photography)", "Disguise", "Law", "Library Use", social, "Psychology", "Spot Hidden", any),
  Professor: job("", 20, 70, "Library Use", tongue, OWN_LANGUAGE, "Psychology", ...times(4, any)),
  Soldier: job("DEX STR", 9, 30, either("Climb", "Swim"), DODGE, fight, gun, "Stealth", survival, ...times(2, drill)),
  "Tribe Member": job("DEX STR", 0, 15, "Climb", either("Fighting:*", "Throw"), "Natural World", "Listen", "Occult", "Spot Hidden", "Swim", survival),
  Zealot: job("APP POW", 0, 30, "History", ...times(2, social), "Psychology", "Stealth", ...times(3, any)),
};
export const CUSTOM = "Custom";
/** Formulas offered for an occupation of your own. "" is EDU×4. */
export const FORMULAS = ["", "APP", "DEX", "POW", "STR"] as const;

export const jobNamed = (s: State, name: string): Job | null => jobOf({ ...s, occupation: name });
export function jobOf(s: State): Job | null {
  if (s.occupation === CUSTOM) return job(s.formula, 0, 99, ...times(8, any));
  return JOBS[s.occupation] ?? null;
}
/** The skill in each of the occupation's slots; null where a choice is still open. */
export const slotSkills = (s: State): (string | null)[] =>
  (jobOf(s)?.slots ?? []).map((slot, i) => (typeof slot === "string" ? slot : s.picks[i] || null));

/** What a choice can be, grouped by family. Skills already used elsewhere are left out. */
export function choices(s: State, index: number): { family: string | null; ids: string[] }[] {
  const slot = jobOf(s)!.slots[index] as { from: string[] };
  const used = new Set(slotSkills(s).filter((id, i) => id && i !== index));
  const free = (ids: string[]) => ids.filter((id) => !used.has(id));
  const out = [{ family: null as string | null, ids: free(slot.from.filter((f) => !f.endsWith(":*"))) }];
  for (const f of slot.from) if (f.endsWith(":*")) out.push({ family: f.slice(0, -2), ids: free(specialities(s, f.slice(0, -2))) });
  return out.filter((g) => g.ids.length || g.family);
}
export const specialities = (s: State, family: string) =>
  [...new Set([...Object.keys(FAMILIES[family].known).map((n) => speciality(family, n)), ...s.extra.filter((id) => familyOf(id)?.family === family)])];

// ---------- points ----------
export type Pool = "job" | "own";
const sum = (r: Record<string, number>) => Object.values(r).reduce((a, b) => a + b, 0);
/** The characteristic that pairs with EDU: the highest the occupation allows. */
const paired = (s: State, j: Job): Characteristic | null =>
  j.best.length ? j.best.reduce((a, b) => (finalValue(s, b)! > finalValue(s, a)! ? b : a)) : null;

export function poolTotal(s: State, pool: Pool): number | null {
  const v = (k: Key) => finalValue(s, k);
  if (pool === "own") { const int = v("INT"); return int === null ? null : int * 2; }
  const j = jobOf(s), edu = v("EDU");
  if (!j || edu === null || j.best.some((k) => v(k) === null)) return null;
  const pair = paired(s, j);
  return edu * 2 + v(pair ?? "EDU")! * 2;
}
/** Negative if a reroll shrank the pool below what is already spent. */
export const poolLeft = (s: State, pool: Pool) => (poolTotal(s, pool) ?? 0) - sum(s.points[pool]);
/** Whether the player spent anything, beyond the Credit Rating filled in for them. */
export const spent = (s: State) => sum(s.points.job) + sum(s.points.own) > Math.min(s.points.job[CREDIT] ?? 0, jobOf(s)?.credit[0] ?? 0);
export const skillTotal = (s: State, id: string) => (baseOf(s, id) ?? 0) + (s.points.job[id] ?? 0) + (s.points.own[id] ?? 0);

/** Never spends more than is left, and keeps Credit Rating within the occupation's range. */
export function setPoints(s: State, pool: Pool, id: string, wanted: number) {
  const now = s.points[pool][id] ?? 0;
  let n = Math.max(0, Math.min(Math.floor(wanted) || 0, now + Math.max(0, poolLeft(s, pool))));
  if (id === CREDIT) {
    const [low, high] = jobOf(s)?.credit ?? [0, 0];
    n = Math.min(Math.max(n, Math.min(low, now + Math.max(0, poolLeft(s, pool)))), high);
  }
  if (n) s.points[pool][id] = n; else delete s.points[pool][id];
}

/** The rules require the minimum Credit Rating, so it is spent as soon as there are points. */
export function fillCredit(s: State) {
  if (poolTotal(s, "job") !== null) setPoints(s, "job", CREDIT, s.points.job[CREDIT] ?? 0);
}

/** Changing a choice carries its points over to the new skill. */
export function setPick(s: State, index: number, id: string) {
  const old = s.picks[index];
  s.picks[index] = id;
  if (old && old !== id && s.points.job[old]) { s.points.job[id] = s.points.job[old]; delete s.points.job[old]; }
}

/** Points in skills the new occupation shares stay; the rest go back to the pool. */
export function setOccupation(s: State, name: string) {
  // A Credit Rating still at the old minimum was never the player's choice.
  if (s.points.job[CREDIT] === jobOf(s)?.credit[0]) delete s.points.job[CREDIT];
  s.occupation = name; s.picks = [];
  const j = jobOf(s), keep = new Set(slotSkills(s));
  for (const id of Object.keys(s.points.job)) if (id !== CREDIT && !keep.has(id)) delete s.points.job[id];
  if (j) fillCredit(s); else s.points.job = {};
}

export function addSpeciality(s: State, family: string, name: string): string | null {
  const clean = name.replace(/[()]/g, "").replace(/\s+/g, " ").trim().slice(0, 30);
  if (!clean) return null;
  const id = speciality(family, clean[0].toUpperCase() + clean.slice(1));
  if (!s.extra.includes(id)) s.extra.push(id);
  return id;
}

/** Takes a speciality off the interest list and returns its interest points. */
export function dropSpeciality(s: State, id: string) {
  s.extra = s.extra.filter((e) => e !== id);
  delete s.points.own[id];
}
/** The eight skills in words, with repeats counted: "Any skill (4)". */
export function skillsText(j: Job): string {
  const n = new Map<string, number>();
  for (const slot of j.slots) { const t = typeof slot === "string" ? slot : slot.label; n.set(t, (n.get(t) ?? 0) + 1); }
  return [...n].map(([t, c]) => (c > 1 ? `${t} (${c})` : t)).join(", ");
}

/** Everything personal interest points can go to, in sheet order. */
export const interestSkills = (s: State) =>
  [...new Set([...LISTED, ...s.extra, ...slotSkills(s).filter((id): id is string => !!id), ...Object.keys(s.points.own)])].sort();

// ---------- explanations ----------
export function formulaText(s: State): string {
  const j = jobOf(s)!, edu = finalValue(s, "EDU"), pair = edu === null || j.best.some((k) => finalValue(s, k) === null) ? null : paired(s, j);
  if (!j.best.length) return edu === null ? "EDU ×4" : `EDU ${edu} ×4`;
  const list = j.best.join(", ").replace(/, (\w+)$/, " or $1");
  if (!pair) return `EDU ×2 + ${list} ×2`;
  return `EDU ${edu} ×2 + ${pair} ${finalValue(s, pair)} ×2${j.best.length > 1 ? ` (the best of ${list})` : ""}`;
}

export function explainPool(s: State, pool: Pool): Explanation | null {
  const total = poolTotal(s, pool);
  if (total === null) return null;
  const line = (k: Key, by: number, plus = "") => ({ amount: `${plus}${finalValue(s, k)! * by}`, label: `${NAMES[k]} ${finalValue(s, k)} ×${by}` });
  const used = sum(s.points[pool]), pair = pool === "job" ? paired(s, jobOf(s)!) : null;
  return {
    title: pool === "job" ? "Occupation points" : "Personal interest points", total: `${total}`,
    lines: pool === "own" ? [line("INT", 2)] : pair ? [line("EDU", 2), line(pair, 2, "+")] : [line("EDU", 4)],
    note: `${used} spent, ${minus(total - used)} left.`,
  };
}

export const aboutSkill = (id: string) => ABOUT[id] ?? FAMILY_ABOUT[familyOf(id)?.family ?? ""] ?? "";

export function explainSkill(s: State, id: string): Explanation | null {
  const base = baseOf(s, id);
  if (base === null) return null;
  const total = skillTotal(s, id), job = s.points.job[id] ?? 0, own = s.points.own[id] ?? 0;
  const from = id === DODGE ? "Half your Dexterity" : id === OWN_LANGUAGE ? "Your Education" : id === CREDIT ? "Everyone starts with none" : "What everyone starts with";
  return {
    title: id, total: `${total}`, about: aboutSkill(id),
    lines: [{ amount: `${base}`, label: from }, ...(job ? [{ amount: `+${job}`, label: "Occupation points" }] : []), ...(own ? [{ amount: `+${own}`, label: "Personal interest points" }] : [])],
    note: `Hard success at ${Math.floor(total / 2)}, extreme at ${Math.floor(total / 5)}.`,
  };
}
