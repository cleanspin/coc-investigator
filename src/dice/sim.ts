import { Body, Box, ContactMaterial, ConvexPolyhedron, Material, Plane, SAPBroadphase, Vec3, World } from "cannon-es";
import { D10_FACES, D10_VERTS, dot, FACES, type Kind, type Vec } from "./shapes";

export interface SimRequest { kinds: Kind[]; halfW: number; halfH: number }
/** frames × dice × (x y z qx qy qz qw), 60 frames a second. */
export interface SimResult { data: Float32Array; frames: number }

const MAX_FRAMES = 130;
export const STRIDE = 7;

/**
 * Throws the dice and records the motion. The outcome is not read from here:
 * the renderer turns each die so its already rolled value is the face that lands up.
 */
function attempt({ kinds, halfW, halfH }: SimRequest): SimResult {
  const world = new World({ gravity: new Vec3(0, -62, 0), allowSleep: true });
  world.broadphase = new SAPBroadphase(world);
  (world.solver as unknown as { iterations: number }).iterations = 8;
  const dieMat = new Material("die"), feltMat = new Material("felt");
  world.addContactMaterial(new ContactMaterial(dieMat, feltMat, { friction: 0.28, restitution: 0.38 }));
  world.addContactMaterial(new ContactMaterial(dieMat, dieMat, { friction: 0.08, restitution: 0.4 }));

  const floor = new Body({ mass: 0, material: feltMat, shape: new Plane() });
  floor.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
  world.addBody(floor);

  const box = new Box(new Vec3(0.5, 0.5, 0.5));
  const kite = new ConvexPolyhedron({ vertices: D10_VERTS.map((v) => new Vec3(...v)), faces: D10_FACES.map((f) => [...f]) });

  // Thrown along the long side of the screen: from the hand on phones, from the side on desktop.
  const portrait = halfH > halfW;
  const side = portrait ? 1 : Math.random() < 0.5 ? -1 : 1;
  const [long, short] = portrait ? [halfH, halfW] : [halfW, halfH];
  const rnd = (a: number, b: number) => a + Math.random() * (b - a);
  const perRow = Math.max(2, Math.min(6, Math.floor((short * 2 - 1) / 1.7)));
  const drift = rnd(-0.18, 0.18);

  const bodies = kinds.map((kind, i) => {
    const row = Math.floor(i / perRow), inRow = Math.min(perRow, kinds.length - row * perRow);
    const across = ((i % perRow) - (inRow - 1) / 2) * 1.6 + rnd(-0.15, 0.15);
    const back = long + 1.4 + (row % 3) * 1.6 + rnd(-0.1, 0.1);
    const speed = long * rnd(2.5, 3.6) + 5;
    const at = (l: number, y: number, s: number) => (portrait ? new Vec3(s, y, l) : new Vec3(l, y, s));
    const body = new Body({
      mass: 1, material: dieMat, shape: kind === "d6" ? box : kite,
      position: at(back * side, 1.6 + Math.floor(row / 3) * 1.7, across),
      velocity: at(-side * speed, rnd(-2, 5), across * rnd(0.6, 1.8) + drift * speed),
      angularVelocity: new Vec3(rnd(-18, 18), rnd(-14, 14), rnd(-18, 18)),
      linearDamping: 0.22, angularDamping: 0.2,
      sleepSpeedLimit: 0.35, sleepTimeLimit: 0.1,
    });
    body.quaternion.setFromEuler(rnd(0, 6.28), rnd(0, 6.28), rnd(0, 6.28));
    world.addBody(body);
    return { body, inX: false, inZ: false };
  });

  const wallX = halfW - 0.75, wallZ = halfH - 0.75;
  const data = new Float32Array(MAX_FRAMES * kinds.length * STRIDE);
  let frames = 0;
  while (frames < MAX_FRAMES) {
    world.step(1 / 120);
    world.step(1 / 120);
    bodies.forEach((d, i) => {
      const { position: p, velocity: v, quaternion: q } = d.body;
      // The screen edge becomes a wall once a die has come in over it.
      if (Math.abs(p.x) < wallX) d.inX = true;
      else if (d.inX) { p.x = Math.sign(p.x) * wallX; if (v.x * p.x > 0) v.x *= -0.5; }
      if (Math.abs(p.z) < wallZ) d.inZ = true;
      else if (d.inZ) { p.z = Math.sign(p.z) * wallZ; if (v.z * p.z > 0) v.z *= -0.5; }
      data.set([p.x, p.y, p.z, q.x, q.y, q.z, q.w], (frames * kinds.length + i) * STRIDE);
    });
    frames++;
    if (frames > 30 && bodies.every((d) => d.body.sleepState === Body.SLEEPING)) break;
  }
  // Drop the tail where nothing visibly moves any more.
  const size = kinds.length * STRIDE, end = (frames - 1) * size;
  const still = (f: number) => {
    for (let i = 0; i < size; i++) if (Math.abs(data[f * size + i] - data[end + i]) > 0.012) return false;
    return true;
  };
  while (frames > 2 && still(frames - 2)) frames--;
  return { data: data.slice(0, frames * size), frames };
}

/** Dice left leaning on a neighbour at the end of the throw. */
function cocked({ data, frames }: SimResult, kinds: Kind[]) {
  return kinds.filter((kind, i) => {
    const [, , , x, y, z, w] = data.subarray(((frames - 1) * kinds.length + i) * STRIDE);
    const up: Vec = [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)];
    return FACES[kind].every((f) => dot(f.n, up) < 0.98);
  }).length;
}

/** Best of a few throws: a cocked die is thrown again, as at the table. */
export function simulate(request: SimRequest): SimResult {
  let best = attempt(request), leaning = cocked(best, request.kinds);
  for (let i = 0; i < 4 && leaning > 0; i++) {
    const next = attempt(request), n = cocked(next, request.kinds);
    if (n < leaning) [best, leaning] = [next, n];
  }
  return best;
}
