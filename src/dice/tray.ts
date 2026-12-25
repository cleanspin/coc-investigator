import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { buildDice, type DieSet } from "./meshes";
import { cross, dot, FACES, type Kind, type Vec } from "./shapes";
import { STRIDE, type SimResult } from "./sim";

export interface ThrownDie {
  look: "d6" | "d10" | "tens";
  /** Face value printed on the die (a d10's ten is its 0). */
  face: number;
  /** Where the die goes once it has been read. */
  slot: HTMLElement;
  /** Dice in the same group fly together. */
  group: string;
}

const FOV = 26, HOLD = 260, FLIGHT = 430, STAGGER = 45, FPS = 68; // recorded at 60, played slightly brisk
const basis = (n: Vec, up: Vec) => new THREE.Quaternion().setFromRotationMatrix(
  new THREE.Matrix4().makeBasis(new THREE.Vector3(...cross(up, n)), new THREE.Vector3(...up), new THREE.Vector3(...n)));
const FACE_UP = basis([0, 1, 0], [0, 0, -1]); // flat on the table, upright to the reader
const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

export class Tray {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(FOV, 1, 1, 200);
  private sun = new THREE.DirectionalLight("#fff4e0", 2.6);
  private shade = new THREE.ShadowMaterial({ opacity: 0.34, color: "#0b1f1a" });
  private sets: Partial<Record<"light" | "dark", DieSet>> = {};
  private worker = new Worker(new URL("./sim.worker.ts", import.meta.url), { type: "module" });
  private waiting = new Map<number, (r: SimResult) => void>();
  private ready = new Map<string, Promise<SimResult>>();
  private nextId = 0;
  private finish: (() => void) | null = null;

  constructor(private canvas: HTMLCanvasElement, private dark: MediaQueryList) {
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.55;
    // Swing the ceiling lights off the camera axis, or every upward face mirrors them and greys out.
    this.scene.environmentRotation.set(1.15, 0, 0.5);
    this.camera.up.set(0, 0, -1);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.radius = 5;
    this.sun.shadow.bias = -0.0006;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), this.shade);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(this.sun, this.sun.target, floor);
    this.worker.onmessage = ({ data }: MessageEvent<SimResult & { id: number }>) => {
      this.waiting.get(data.id)?.(data);
      this.waiting.delete(data.id);
    };
    this.renderer.compile(this.scene, this.camera);
  }

  /** Pixels per die edge for a throw of this size on this screen. */
  private layout(count: number) {
    const w = innerWidth, h = innerHeight;
    const px = Math.max(40, Math.min(count > 8 ? 74 : 92, Math.sqrt(w * h) / (count > 8 ? 12.5 : 8.5)));
    return { w, h, px, halfW: w / px / 2, halfH: h / px / 2 };
  }

  private simulate(kinds: Kind[]) {
    const { halfW, halfH } = this.layout(kinds.length);
    const key = `${kinds.join()}|${halfW}|${halfH}`;
    const start = () => new Promise<SimResult>((resolve) => {
      const id = this.nextId++;
      this.waiting.set(id, resolve);
      this.worker.postMessage({ id, kinds, halfW, halfH });
    });
    return { take: () => { const r = this.ready.get(key) ?? start(); this.ready.delete(key); return r; },
      warm: () => { if (!this.ready.has(key)) { this.ready.clear(); this.ready.set(key, start()); } } };
  }

  /** Work out the next big throw ahead of time so it starts the instant it is asked for. */
  warm(count: number) { this.simulate(Array(count).fill("d6")).warm(); }

  /** Jump to the end of the current throw. */
  skip() { this.finish?.(); }

  async throw(dice: ThrownDie[], landed: (group: string) => void): Promise<void> {
    const kinds = dice.map((d): Kind => (d.look === "d6" ? "d6" : "d10"));
    const { w, h, px } = this.layout(dice.length);
    const sim = await this.simulate(kinds).take();
    const theme = this.dark.matches ? "dark" : "light";
    const set = (this.sets[theme] ??= buildDice(theme));

    const height = h / px / 2 / Math.tan((FOV * Math.PI) / 360);
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.position.set(0, height, 0);
    this.camera.lookAt(0, 0, 0);
    this.camera.updateProjectionMatrix();
    const reach = Math.hypot(w, h) / px / 2 + 1;
    this.sun.position.set(-reach * 0.55, reach * 1.6, -reach * 0.6);
    Object.assign(this.sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 0.1, far: reach * 4 });
    this.sun.shadow.camera.updateProjectionMatrix();
    this.shade.opacity = theme === "dark" ? 0.55 : 0.34;

    const last = (sim.frames - 1) * dice.length;
    const read = (index: number, p: THREE.Vector3, q: THREE.Quaternion) => {
      const o = index * STRIDE;
      p.fromArray(sim.data, o); q.fromArray(sim.data, o + 3);
    };
    const groups = [...new Set(dice.map((d) => d.group))];
    const actors = dice.map((die, i) => {
      const from = new THREE.Vector3(), rest = new THREE.Quaternion();
      read(last + i, from, rest);
      const faces = FACES[kinds[i]];
      const top = new THREE.Vector3(0, 1, 0).applyQuaternion(rest.clone().invert()).toArray() as Vec;
      const up = faces.reduce((a, b) => (dot(b.n, top) > dot(a.n, top) ? b : a));
      const want = faces.find((f) => f.value === die.face)!;
      // Turn the printed die inside its physical body: a symmetry of the solid, so nothing shows.
      const inner = set[die.look].clone();
      const upBasis = basis(up.n, up.up);
      inner.quaternion.copy(upBasis).multiply(basis(want.n, want.up).invert());
      inner.castShadow = true;
      const body = new THREE.Group();
      body.add(inner);
      this.scene.add(body);
      return { die, body, from, rest, upright: FACE_UP.clone().multiply(upBasis.invert()), order: groups.indexOf(die.group), target: null as THREE.Vector4 | null };
    });

    const settle = (sim.frames / FPS) * 1000;
    const total = settle + HOLD + FLIGHT + (groups.length - 1) * STAGGER;
    const pa = new THREE.Vector3(), pb = new THREE.Vector3(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
    const done = new Set<string>();
    const land = (group: string) => { if (!done.has(group)) { done.add(group); landed(group); } };

    const pose = (t: number) => {
      if (t < settle) {
        const f = Math.min(sim.frames - 1, (t / 1000) * FPS), i = Math.floor(f), j = Math.min(sim.frames - 1, i + 1);
        actors.forEach((a, k) => {
          read(i * dice.length + k, pa, qa); read(j * dice.length + k, pb, qb);
          a.body.position.lerpVectors(pa, pb, f - i);
          a.body.quaternion.slerpQuaternions(qa, qb, f - i);
        });
        return;
      }
      for (const a of actors) {
        const k = Math.max(0, Math.min(1, (t - settle - HOLD - a.order * STAGGER) / FLIGHT)), e = ease(k);
        if (k === 1) { a.body.visible = false; land(a.die.group); continue; }
        if (k > 0 && !a.target) {
          const r = a.die.slot.getBoundingClientRect(), y = 0.6, shrink = (height - y) / height;
          a.target = new THREE.Vector4(((r.x + r.width / 2 - w / 2) / px) * shrink, y, ((r.y + r.height / 2 - h / 2) / px) * shrink,
            (r.width / px) * shrink * (a.die.look === "d6" ? 1 : 0.8));
        }
        a.body.position.copy(a.from);
        if (a.target) {
          a.body.position.lerp(pa.set(a.target.x, a.target.y, a.target.z), e);
          a.body.position.y += Math.sin(k * Math.PI) * 1.4;
          a.body.scale.setScalar(1 + (a.target.w - 1) * e);
        }
        a.body.quaternion.slerpQuaternions(a.rest, a.upright, Math.min(1, e * 1.6));
      }
    };

    return new Promise((resolve) => {
      let raf = 0, start = 0, closed = false;
      this.finish = () => {
        if (closed) return;
        closed = true;
        cancelAnimationFrame(raf);
        this.finish = null;
        for (const a of actors) this.scene.remove(a.body);
        this.renderer.clear();
        this.canvas.classList.remove("live");
        groups.forEach(land);
        resolve();
      };
      const tick = (now: number) => {
        start ||= now;
        pose(now - start);
        this.renderer.render(this.scene, this.camera);
        if (now - start >= total) this.finish?.();
        else raf = requestAnimationFrame(tick);
      };
      this.canvas.classList.add("live");
      raf = requestAnimationFrame(tick);
    });
  }
}
