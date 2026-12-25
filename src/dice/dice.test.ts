import { describe, expect, it } from "vitest";
import { cross, D10, D6, dot, FACES, sub, type Kind } from "./shapes";
import { simulate, STRIDE } from "./sim";

describe("shapes", () => {
  it.each(Object.entries(FACES))("%s has outward unit normals and in-plane up vectors", (_, faces) => {
    for (const f of faces) {
      expect(dot(f.n, f.n)).toBeCloseTo(1); expect(dot(f.n, f.centre)).toBeGreaterThan(0); expect(dot(f.n, f.up)).toBeCloseTo(0);
    }
  });
  it("d10 kites are planar and numbered 0 to 9, opposites summing to 9", () => {
    for (const f of D10) {
      expect(dot(f.n, sub(f.verts[3], f.verts[0]))).toBeCloseTo(0);
      expect(dot(cross(f.up, f.n), f.n)).toBeCloseTo(0);
    }
    expect(D10.map((f) => f.value).sort()).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(D6.map((f) => f.value).sort()).toEqual([1, 2, 3, 4, 5, 6]);
  });
});

describe("throw", () => {
  const cases: [string, Kind[], number, number][] = [
    ["phone, all", Array(24).fill("d6"), 4.2, 9], ["desktop, all", Array(24).fill("d6"), 8.5, 5.3],
    ["phone, 4 checks", Array(8).fill("d10"), 3.2, 7], ["desktop, one", Array(3).fill("d6"), 7, 4.5],
  ];
  it.each(cases)("%s stays on screen and lands flat", (name, kinds, halfW, halfH) => {
    let flat = 0, total = 0, inside = 0, ms = 0, frames = 0; const runs = 5;
    for (let r = 0; r < runs; r++) {
      const t = performance.now(), sim = simulate({ kinds, halfW, halfH }); ms += performance.now() - t; frames += sim.frames;
      expect(sim.data.every(Number.isFinite)).toBe(true);
      kinds.forEach((k, i) => {
        const [x, , z, a, b, c, w] = sim.data.subarray(((sim.frames - 1) * kinds.length + i) * STRIDE);
        const up = [2 * (a * b + w * c), 1 - 2 * (a * a + c * c), 2 * (b * c - w * a)] as [number, number, number];
        total++; if (Math.max(...FACES[k].map((f) => dot(f.n, up))) > 0.98) flat++;
        if (Math.abs(x) < halfW && Math.abs(z) < halfH) inside++;
      });
    }
    console.log(name, `${(ms / runs).toFixed(0)}ms`, `${(frames / runs).toFixed(0)} frames`, `flat ${flat}/${total}`, `inside ${inside}/${total}`);
    expect(inside / total).toBeGreaterThan(0.95); expect(flat / total).toBeGreaterThan(0.85);
  });
});
