/** Die geometry shared by the physics worker and the renderer. */
export type Vec = [number, number, number];
export type Kind = "d6" | "d10";
/** n = outward normal, up = direction that reads as "up" on the printed face. */
export interface Face { n: Vec; up: Vec; centre: Vec; verts: Vec[]; value: number }

export const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec, b: Vec): Vec =>
  [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a: Vec): Vec => { const l = Math.hypot(...a); return [a[0] / l, a[1] / l, a[2] / l]; };

const cube = (n: Vec, up: Vec, value: number): Face =>
  ({ n, up, value, centre: [n[0] / 2, n[1] / 2, n[2] / 2], verts: [] });

/** Unit cube. Order matches three's box groups: +x -x +y -y +z -z. Opposites sum to 7. */
export const D6: Face[] = [
  cube([1, 0, 0], [0, 1, 0], 3), cube([-1, 0, 0], [0, 1, 0], 4),
  cube([0, 1, 0], [0, 0, -1], 1), cube([0, -1, 0], [0, 0, 1], 6),
  cube([0, 0, 1], [0, 1, 0], 2), cube([0, 0, -1], [0, 1, 0], 5),
];

/** Pentagonal trapezohedron: two poles and a zigzag belt of ten vertices. */
const R = 0.76, H = 0.72, C = Math.cos(Math.PI / 5);
const belt = (H * (1 - C)) / (1 + C); // makes every kite planar
export const D10_VERTS: Vec[] = [
  [0, H, 0], [0, -H, 0],
  ...Array.from({ length: 10 }, (_, i): Vec =>
    [R * Math.cos((i * Math.PI) / 5), i % 2 ? belt : -belt, R * Math.sin((i * Math.PI) / 5)]),
];
export const D10_FACES: number[][] = [];
for (let i = 0; i < 10; i++) {
  const [prev, next] = [2 + ((i + 9) % 10), 2 + ((i + 1) % 10)];
  D10_FACES.push(i % 2 === 0 ? [0, next, 2 + i, prev] : [1, prev, 2 + i, next]);
}
export const D10: Face[] = D10_FACES.map((ids) => {
  const verts = ids.map((i) => D10_VERTS[i]);
  const n = unit(cross(sub(verts[1], verts[0]), sub(verts[2], verts[1])));
  const mid: Vec = [0, 1, 2].map((k) => verts.reduce((s, v) => s + v[k], 0) / 4) as Vec;
  return { n, up: unit(sub(verts[0], verts[2])), centre: mid, verts, value: -1 };
});
[0, 8, 2, 6, 4].forEach((value, i) => { D10[i * 2].value = value; });
for (const f of D10) if (f.value < 0) f.value = 9 - D10.find((g) => dot(g.n, f.n) < -0.99)!.value;

export const FACES: Record<Kind, Face[]> = { d6: D6, d10: D10 };
