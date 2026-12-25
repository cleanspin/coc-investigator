import { describe, expect, it } from "vitest";
import * as R from "./rules";

const base = (age: number): R.State => ({
  ...R.emptyState(), age,
  rolls: { STR: [3, 3, 4], DEX: [4, 4, 4], POW: [5, 5, 1], CON: [2, 3, 4], APP: [3, 3, 3], EDU: [4, 4], SIZ: [3, 3], INT: [6, 6], LUCK: [1, 2, 3] },
});
const seq = (...v: number[]) => () => v.shift()!;

describe("rolling", () => {
  it("scores both formulas", () => {
    expect(R.score("STR", [6, 6, 6])).toBe(90);
    expect(R.score("SIZ", [1, 1])).toBe(40);
  });
  it("draws fair, in-range dice", () => {
    const n = 60000, seen = new Array(6).fill(0);
    for (let i = 0; i < n; i++) seen[R.cryptoDie(6) - 1]++;
    const chi = seen.reduce((a, c) => a + (c - n / 6) ** 2 / (n / 6), 0);
    expect(chi).toBeLessThan(30); // p well below 0.0001 for 5 df
  });
});

describe("age", () => {
  it.each([[15, 0, 5, 0, 0], [19, 0, 5, 0, 0], [20, 1, 0, 0, 0], [39, 1, 0, 0, 0], [40, 2, 5, 5, 1], [59, 3, 10, 10, 2], [60, 4, 20, 15, 3], [79, 4, 40, 20, 4], [89, 4, 80, 25, 5]])(
    "%i", (age, checks, deduct, app, move) => expect(R.bracketFor(age)).toMatchObject({ checks, deduct, app, move }));
  it("chains EDU checks and needs to beat, not match, EDU", () => {
    expect(R.rollChecks(70, 3, seq(70, 71, 10, 80))).toEqual([
      { roll: 70, against: 70, gain: null }, { roll: 71, against: 70, gain: 10 }, { roll: 80, against: 80, gain: null }]);
  });
  it("caps EDU at 99", () => {
    const s = base(25); s.rolls.EDU = [6, 6]; s.checks = [{ roll: 100, against: 90, gain: 10 }];
    expect(R.finalValue(s, "EDU")).toBe(99);
  });
  it("teenagers keep the better Luck and lose 5 EDU", () => {
    const s = base(17); expect(R.luckDue(s)).toBe(true); s.luck2 = [6, 6, 1];
    expect(R.finalValue(s, "LUCK")).toBe(65); expect(R.finalValue(s, "EDU")).toBe(65);
    s.age = 30; expect(R.finalValue(s, "LUCK")).toBe(30);
  });
  it("tracks deductions", () => {
    const s = base(55); s.taken = { STR: 5 };
    expect(R.leftToTake(s)).toBe(5); expect(R.finalValue(s, "STR")).toBe(45); expect(R.finalValue(s, "APP")).toBe(35);
  });
});

describe("derived", () => {
  it("computes the sheet", () => {
    expect(R.derived(base(25))).toEqual({ hp: 10, mp: 11, san: 55, move: 8, bonus: "None", build: 0, occupation: 280, interest: 180 });
  });
  it.each([[64, -2], [65, -1], [84, -1], [85, 0], [124, 0], [125, 1], [164, 1], [165, 2]])("build at %i", (t, b) => expect(R.damageBonus(t).build).toBe(b));
  it.each([[50, 50, 60, 7], [60, 50, 60, 8], [60, 60, 60, 8], [70, 50, 60, 8], [70, 65, 60, 9]])("move %i/%i/%i", (a, b, c, m) => expect(R.movement(a, b, c, 25)).toBe(m));
});

describe("explanations", () => {
  const num = (t: string) => +t.replace("−", "-").replace("+", "");
  it("always add up to the value shown", () => {
    for (let i = 0; i < 3000; i++) {
      const s = R.emptyState();
      s.age = 14 + R.cryptoDie(75);
      for (const k of R.KEYS) s.rolls[k] = R.rollDice(k, R.cryptoDie);
      const b = R.bracketFor(s.age);
      s.checks = R.rollChecks(R.finalValue(s, "EDU")!, b.checks, R.cryptoDie);
      s.taken[b.pool[0]] = Math.min(b.deduct, R.rolled(s, b.pool[0])!);
      for (const k of R.CHARACTERISTICS) {
        const e = R.explain(s, k)!;
        expect(e.lines.reduce((n, l) => n + num(l.amount), 0)).toBe(R.finalValue(s, k));
        expect(e.total).toBe(`${R.finalValue(s, k)}`);
      }
      for (const k of ["move", "occupation", "interest"] as const) {
        const e = R.explain(s, k)!;
        expect(e.lines.reduce((n, l) => n + num(l.amount), 0)).toBe(num(e.total));
      }
    }
  });
  it("shows both Luck rolls for teenagers and nothing before rolling", () => {
    const s = base(17); s.luck2 = [6, 6, 1];
    expect(R.explain(s, "LUCK")!.lines.map((l) => l.amount)).toEqual(["30", "65"]);
    expect(R.explain(R.emptyState(), "hp")).toBeNull();
  });
});
