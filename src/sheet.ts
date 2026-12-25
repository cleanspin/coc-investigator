/** What goes in each box of the printed investigator sheet. Pure logic, no DOM. */
import { checksDue, leftToTake, luckDue, type State } from "./rules";
import { complete } from "./roster";
import { baseOf, CREDIT, DODGE, familyOf, jobOf, OWN_LANGUAGE, poolLeft, skillTotal, slotSkills } from "./skills";

export interface SkillRow {
  /** Empty for a line to write on. */
  name: string;
  /** Printed small under the line, naming the family it belongs to. */
  caption: string;
  base: string;
  value: number | null;
  raised: boolean;
  /** Credit Rating and Cthulhu Mythos never earn improvement ticks. */
  tick: boolean;
}

export const MYTHOS = "Cthulhu Mythos";
/** The game's order, down three columns. "Family:n" is n lines for that family. */
const ORDER = [
  "Accounting", "Anthropology", "Appraise", "Archaeology", "Art/Craft:2", "Charm", "Climb", CREDIT, MYTHOS, "Disguise", DODGE, "Drive Auto",
  "Electrical Repair", "Fast Talk", "Fighting (Brawl)", "Fighting:2", "Firearms (Handgun)",
  "Firearms (Rifle/Shotgun)", "Firearms:1", "First Aid", "History", "Intimidate", "Jump", "Language:3", OWN_LANGUAGE, "Law", "Library Use", "Listen",
  "Locksmith", "Mechanical Repair", "Medicine", "Natural World", "Navigate", "Occult",
  "Persuade", "Pilot:1", "Psychoanalysis", "Psychology", "Ride", "Science:3", "Sleight of Hand", "Spot Hidden", "Stealth", "Survival:1", "Swim", "Throw", "Track",
];
const SPARE = 4;
const percent = (n: number) => `(${`${n}`.padStart(2, "0")}%)`;

export function skillRows(s: State): SkillRow[] {
  const points = (id: string) => (s.points.job[id] ?? 0) + (s.points.own[id] ?? 0);
  const row = (id: string, name = id, caption = ""): SkillRow => ({
    name, caption, value: baseOf(s, id) === null ? null : skillTotal(s, id), raised: points(id) > 0, tick: id !== CREDIT && id !== MYTHOS,
    base: id === DODGE ? "(half DEX)" : id === OWN_LANGUAGE ? "(EDU)" : percent(baseOf(s, id) ?? 0),
  });
  const line = (caption = "", base = ""): SkillRow => ({ name: "", caption, base, value: null, raised: false, tick: true });

  // Skills the sheet has no printed row for: the job's, and any with points.
  const extra = [...new Set([...slotSkills(s), ...Object.keys(s.points.job), ...Object.keys(s.points.own)])]
    .filter((id): id is string => !!id && !ORDER.includes(id)).sort();
  const out = ORDER.flatMap((entry) => {
    if (entry === OWN_LANGUAGE) return [row(entry, "", entry)];
    const [family, count] = entry.split(":");
    if (!count) return [row(entry)];
    const label = family === "Language" ? "Language (Other)" : family;
    return Array.from({ length: +count }, (_, i) => {
      const at = extra.findIndex((id) => familyOf(id)?.family === family), caption = i ? "" : label;
      if (at < 0) return line(caption, i || family === "Fighting" || family === "Firearms" ? "" : percent(baseOf(s, `${family} (Other)`)!));
      const id = extra.splice(at, 1)[0];
      return row(id, familyOf(id)!.name, caption);
    });
  });
  out.push(...extra.map((id) => row(id)));
  while (out.length < ORDER_LENGTH + SPARE) out.push(line());
  return out;
}
const ORDER_LENGTH = ORDER.reduce((n, e) => n + Number(e.split(":")[1] ?? 1), 0);

const dollars = (n: number) => `$${n.toLocaleString("en-US")}`;
/** The 1920s wealth table. */
export function wealth(credit: number): { spending: string; cash: string; assets: string } {
  if (credit <= 0) return { spending: "$0.50", cash: "$0.50", assets: "None" };
  if (credit >= 99) return { spending: "$5,000", cash: "$50,000", assets: "$5,000,000 or more" };
  const [spending, cash, assets] = credit < 10 ? [2, 1, 10] : credit < 50 ? [10, 2, 50] : credit < 90 ? [50, 5, 500] : [250, 20, 2000];
  return { spending: dollars(spending), cash: dollars(credit * cash), assets: dollars(credit * assets) };
}

/** What still has to be done before the numbers are final. */
export function unfinished(s: State): string[] {
  if (!complete(s)) return ["characteristics not rolled"];
  const out: string[] = [], many = (n: number, what: string) => `${n} ${what}${n === 1 ? "" : "s"}`;
  if (checksDue(s)) out.push(`${many(checksDue(s), "EDU check")} to roll`);
  if (luckDue(s)) out.push("second Luck to roll");
  if (leftToTake(s)) out.push(`${many(leftToTake(s), "point")} to take off for age`);
  if (!jobOf(s)) out.push("no occupation");
  const open = slotSkills(s).filter((id) => !id).length, job = poolLeft(s, "job"), own = poolLeft(s, "own");
  if (open) out.push(`${many(open, "job skill")} to choose`);
  if (jobOf(s) && job) out.push(job > 0 ? `${many(job, "job point")} left` : `${-job} job points too many`);
  if (own) out.push(own > 0 ? `${many(own, "interest point")} left` : `${-own} interest points too many`);
  return out;
}
