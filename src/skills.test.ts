import { describe, expect, it } from "vitest";
import * as R from "./rules";
import { ART } from "./art";
import { JOB_GROUPS } from "./jobs";
import * as S from "./skills";

const make = (occupation: string): R.State => {
  const s: R.State = { ...R.emptyState(), age: 25,
    rolls: { STR: [3, 3, 4], DEX: [4, 4, 4], POW: [5, 5, 1], CON: [2, 3, 4], APP: [3, 3, 3], EDU: [4, 4], SIZ: [3, 3], INT: [6, 6], LUCK: [1, 2, 3] } };
  S.setOccupation(s, occupation);
  return s;
};

describe("occupations", () => {
  it.each(Object.entries(S.JOBS))("%s has eight real skills and a sane credit range", (_, j) => {
    expect(j.slots).toHaveLength(8);
    expect(j.credit[0]).toBeLessThan(j.credit[1]);
    for (const slot of j.slots) for (const id of typeof slot === "string" ? [slot] : slot.from)
      expect(id.endsWith(":*") ? id.slice(0, -2) in S.FAMILIES : S.isSkill(id), id).toBe(true);
  });
  it("are all described once, each with a drawing", () => {
    expect(Object.keys(ART).sort()).toEqual([...Object.keys(S.JOBS), S.CUSTOM].sort());
    expect(Object.values(JOB_GROUPS).flatMap((g) => Object.keys(g)).sort()).toEqual(Object.keys(S.JOBS).sort());
    expect(S.skillsText(S.JOBS.Professor)).toBe("Library Use, Another language, Language (Own), Psychology, Any skill (4)");
  });
  it("sets the points: EDU×4, or EDU×2 plus the best allowed", () => {
    expect(S.poolTotal(make("Professor"), "job")).toBe(280);
    expect(S.poolTotal(make("Soldier"), "job")).toBe(70 * 2 + 60 * 2); // DEX 60 beats STR 50
    expect(S.formulaText(make("Soldier"))).toBe("EDU 70 ×2 + DEX 60 ×2 (the best of DEX or STR)");
    expect(S.poolTotal(make("Soldier"), "own")).toBe(180);
    expect(S.poolTotal(make(""), "job")).toBeNull();
  });
  it("custom occupations use the chosen formula", () => {
    const s = make(S.CUSTOM); s.formula = "POW";
    expect(S.poolTotal(s, "job")).toBe(70 * 2 + 55 * 2);
  });
});

describe("points", () => {
  it("never overspends and respects Credit Rating", () => {
    const s = make("Professor");
    S.setPoints(s, "job", S.CREDIT, 500); expect(s.points.job[S.CREDIT]).toBe(70);
    S.setPoints(s, "job", "Psychology", 500); expect(s.points.job.Psychology).toBe(210); // 280 less Credit Rating
    expect(S.poolLeft(s, "job")).toBe(0);
    S.setPoints(s, "job", "Psychology", -5); expect(s.points.job.Psychology).toBeUndefined();
    S.setPoints(s, "job", "Psychology", NaN); expect(s.points.job.Psychology).toBeUndefined();
  });
  it("adds both pools to the base", () => {
    const s = make("Professor");
    S.setPoints(s, "job", "Library Use", 40); S.setPoints(s, "own", "Library Use", 5);
    expect(S.skillTotal(s, "Library Use")).toBe(65);
    expect(S.explainSkill(s, "Library Use")!.lines.map((l) => l.amount)).toEqual(["20", "+40", "+5"]);
    expect([S.baseOf(s, S.DODGE), S.baseOf(s, S.OWN_LANGUAGE), S.baseOf(s, "Science (Mathematics)"), S.baseOf(s, "Science (Alchemy)")]).toEqual([30, 70, 10, 1]);
  });
  it("moves points with a changed choice and hides used skills", () => {
    const s = make("Professor");
    S.setPick(s, 4, "Occult"); S.setPoints(s, "job", "Occult", 30); S.setPick(s, 4, "History");
    expect(s.points.job).toEqual({ History: 30, [S.CREDIT]: 20 });
    expect(S.choices(s, 5).flatMap((g) => g.ids)).not.toContain("History");
  });
  it("says what every skill is for", () => {
    for (const id of [...S.LISTED, S.CREDIT, "Science (Biology)", "Survival (Swamp)"]) expect(S.aboutSkill(id), id).not.toBe("");
    for (const f of Object.keys(S.FAMILIES)) expect(S.aboutSkill(`${f} (New)`), f).not.toBe("");
  });
  it("fills in the minimum Credit Rating and will not go below it", () => {
    const s = make("Professor");
    expect(s.points.job).toEqual({ [S.CREDIT]: 20 }); expect(S.spent(s)).toBe(false);
    S.setPoints(s, "job", S.CREDIT, 0); expect(s.points.job[S.CREDIT]).toBe(20);
    S.setPoints(s, "job", S.CREDIT, 25); expect(S.spent(s)).toBe(true);
    S.setOccupation(s, "Lawyer"); expect(s.points.job[S.CREDIT]).toBe(30);
    S.setOccupation(s, "Journalist"); expect(s.points.job[S.CREDIT]).toBe(9);
    S.setOccupation(s, "Drifter"); expect(s.points.job).toEqual({});
    const blank = { ...R.emptyState() }; S.setOccupation(blank, "Lawyer"); expect(blank.points.job).toEqual({});
  });
  it("returns points a new occupation cannot hold", () => {
    const s = make("Professor");
    S.setPoints(s, "job", "Library Use", 40); S.setPoints(s, "job", "Psychology", 20); S.setPoints(s, "job", S.CREDIT, 60);
    S.setOccupation(s, "Zealot");
    expect(s.points.job).toEqual({ Psychology: 20, [S.CREDIT]: 30 });
  });
  it("adds typed specialities once", () => {
    const s = make("Antiquarian");
    expect(S.addSpeciality(s, "Art/Craft", "  bookbinding ")).toBe("Art/Craft (Bookbinding)");
    S.addSpeciality(s, "Art/Craft", "bookbinding"); expect(s.extra).toHaveLength(1);
    expect(S.interestSkills(s)).toContain("Art/Craft (Bookbinding)");
    expect(S.addSpeciality(s, "Art/Craft", " () ")).toBeNull();
    S.setPoints(s, "own", "Art/Craft (Bookbinding)", 20); S.dropSpeciality(s, "Art/Craft (Bookbinding)");
    expect([s.extra, s.points.own]).toEqual([[], {}]);
  });
});
