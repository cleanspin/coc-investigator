import { describe, expect, it } from "vitest";
import { emptyState, type State } from "./rules";
import { skillRows, unfinished, wealth } from "./sheet";
import { setOccupation, setPick, setPoints } from "./skills";

const make = (): State => ({ ...emptyState(), age: 25, rolls: { STR: [3, 3, 3], DEX: [4, 4, 3], POW: [4, 4, 4], CON: [3, 3, 3], APP: [3, 3, 3], EDU: [5, 5], SIZ: [3, 3], INT: [4, 4], LUCK: [3, 3, 3] },
  checks: [{ roll: 10, against: 80, gain: null }] });

describe("printed sheet", () => {
  it("has the game's 57 rows, starting each column where the game does", () => {
    const rows = skillRows(emptyState());
    expect(rows).toHaveLength(57);
    expect([rows[0].name, rows[19].name, rows[38].name]).toEqual(["Accounting", "Firearms (Rifle/Shotgun)", "Persuade"]);
    expect(rows.find((r) => r.name === "Dodge")!.value).toBeNull();
    expect(rows.filter((r) => !r.tick).map((r) => r.name)).toEqual(["Credit Rating", "Cthulhu Mythos"]);
  });
  it("puts chosen skills on their family's lines and the rest on spare ones", () => {
    const s = make(); setOccupation(s, "Professor");
    setPick(s, 4, "Science (Biology)"); setPick(s, 5, "Pilot (Boat)"); setPick(s, 6, "Pilot (Aircraft)"); setPick(s, 7, "Operate Heavy Machinery");
    setPoints(s, "job", "Science (Biology)", 40);
    const rows = skillRows(s);
    expect(rows).toHaveLength(57);
    expect(rows.find((r) => r.caption === "Science")).toMatchObject({ name: "Biology", value: 41, raised: true });
    expect(rows.find((r) => r.caption === "Pilot")!.name).toBe("Aircraft");
    expect(rows.slice(-4).map((r) => r.name)).toEqual(["Operate Heavy Machinery", "Pilot (Boat)", "", ""]);
  });
  it("never drops a skill, however many there are", () => {
    const s = make();
    for (let i = 0; i < 12; i++) s.points.own[`Science (S${i})`] = 1;
    expect(skillRows(s).filter((r) => /S\d+/.test(r.name))).toHaveLength(12);
  });
  it("reads wealth from Credit Rating", () => {
    expect(wealth(0).cash).toBe("$0.50"); expect(wealth(9)).toEqual({ spending: "$2", cash: "$9", assets: "$90" });
    expect(wealth(30)).toEqual({ spending: "$10", cash: "$60", assets: "$1,500" }); expect(wealth(50).assets).toBe("$25,000");
    expect(wealth(90).cash).toBe("$1,800"); expect(wealth(99).spending).toBe("$5,000");
  });
  it("says what is still to do", () => {
    expect(unfinished(emptyState())).toEqual(["characteristics not rolled"]);
    const s = make(); expect(unfinished(s)).toEqual(["no occupation", "140 interest points left"]);
    setPoints(s, "own", "Listen", 140); setOccupation(s, "Professor");
    expect(unfinished(s)).toContain("300 job points left");
  });
});
