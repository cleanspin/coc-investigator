import * as THREE from "three";
import { ConvexGeometry } from "three/examples/jsm/geometries/ConvexGeometry.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { cross, D10, D6, dot, type Vec } from "./shapes";

/** "die" is every normal die; "tens" marks the tens die of a percentile pair. */
export type Skin = "die" | "tens";
interface Paint { base: string; swirl: string[]; mark: string; edge: string }

const PAINT: Record<"light" | "dark", Record<Skin, Paint>> = {
  light: {
    die: { base: "#12362f", swirl: ["#1f5a4c", "#0a211d", "#2c7562", "#0d2a25"], mark: "#ecd9a4", edge: "#1a4a3f" },
    tens: { base: "#6d1a1c", swirl: ["#942b29", "#430d11", "#a83a32", "#560f14"], mark: "#f0dfb2", edge: "#8a2725" },
  },
  dark: {
    die: { base: "#e6dcc2", swirl: ["#f3ecd8", "#cfc09b", "#faf5e6", "#dccfae"], mark: "#17332c", edge: "#f1e9d3" },
    tens: { base: "#a03330", swirl: ["#c04a42", "#6f1c1f", "#cf5b4e", "#7f2224"], mark: "#f7e9c4", edge: "#b9443d" },
  },
};

function canvas(w: number, h: number) {
  const el = document.createElement("canvas");
  el.width = w; el.height = h;
  return [el, el.getContext("2d")!] as const;
}

/** Cast-resin marbling: overlapping soft blobs, then a few fine veins. */
function marble(g: CanvasRenderingContext2D, x: number, y: number, s: number, p: Paint) {
  g.save();
  g.beginPath(); g.rect(x, y, s, s); g.clip();
  g.fillStyle = p.base; g.fillRect(x, y, s, s);
  for (let i = 0; i < 14; i++) {
    const cx = x + Math.random() * s, cy = y + Math.random() * s, r = s * (0.12 + Math.random() * 0.34);
    const grad = g.createRadialGradient(cx, cy, 0, cx, cy, r);
    grad.addColorStop(0, p.swirl[i % p.swirl.length] + "b0"); grad.addColorStop(1, p.swirl[i % p.swirl.length] + "00");
    g.fillStyle = grad; g.fillRect(x, y, s, s);
  }
  g.lineWidth = s * 0.006; g.strokeStyle = p.swirl[2] + "70";
  for (let i = 0; i < 4; i++) {
    const r = () => Math.random() * s;
    g.beginPath(); g.moveTo(x + r(), y); g.bezierCurveTo(x + r(), y + r(), x + r(), y + r(), x + r(), y + s); g.stroke();
  }
  g.restore();
}

const PIPS: Record<number, [number, number][]> = {
  1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
};

/** The single pip is an open eye. */
function eye(g: CanvasRenderingContext2D, c: number, s: number, colour: string) {
  const w = s * 0.27, h = s * 0.2;
  g.strokeStyle = g.fillStyle = colour; g.lineWidth = s * 0.035; g.lineJoin = "round";
  g.beginPath(); g.moveTo(c - w, c); g.quadraticCurveTo(c, c - h * 2, c + w, c); g.quadraticCurveTo(c, c + h * 2, c - w, c); g.closePath(); g.stroke();
  g.beginPath(); g.arc(c, c, s * 0.1, 0, 7); g.fill();
}

const texture = (el: HTMLCanvasElement, colour: boolean) => {
  const t = new THREE.CanvasTexture(el);
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};

const resin = (map: THREE.Texture, bumpMap: THREE.Texture) => new THREE.MeshPhysicalMaterial({
  map, bumpMap, bumpScale: 2.2, roughness: 0.42, metalness: 0, clearcoat: 0.7, clearcoatRoughness: 0.16,
});

function buildD6(p: Paint) {
  const geometry = new RoundedBoxGeometry(1, 1, 1, 4, 0.13);
  const pos = geometry.attributes.position, uv = geometry.attributes.uv;
  const S = 256;
  const materials = D6.map((face, i) => {
    const right = cross(face.up, face.n), group = geometry.groups[i];
    for (let v = group.start; v < group.start + group.count; v++) {
      const at: Vec = [pos.getX(v), pos.getY(v), pos.getZ(v)];
      uv.setXY(v, dot(at, right) + 0.5, dot(at, face.up) + 0.5);
    }
    const [col, g] = canvas(S, S), [bump, b] = canvas(S, S);
    marble(g, 0, 0, S, p);
    b.fillStyle = "#fff"; b.fillRect(0, 0, S, S);
    if (face.value === 1) { eye(g, S / 2, S, p.mark); eye(b, S / 2, S, "#555"); }
    else for (const [x, y] of PIPS[face.value]) {
      for (const [ctx, fill] of [[g, p.mark], [b, "#333"]] as const) {
        ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(S / 2 + x * S * 0.225, S / 2 + y * S * 0.225, S * 0.078, 0, 7); ctx.fill();
      }
    }
    return resin(texture(col, true), texture(bump, false));
  });
  return new THREE.Mesh(geometry, materials);
}

function buildD10(p: Paint, tens: boolean) {
  // Pull each kite in from its edges; the hull of the insets gives real chamfers.
  const points = D10.flatMap((f) => f.verts.map((v) =>
    new THREE.Vector3(...v).lerp(new THREE.Vector3(...f.centre), 0.075)));
  const geometry = new ConvexGeometry(points);
  const pos = geometry.attributes.position, normal = geometry.attributes.normal;
  const uvs = new Float32Array(pos.count * 2);
  const CELL = 256, COLS = 4, SPAN = 1.7; // SPAN = world units across one atlas cell
  const [col, g] = canvas(CELL * COLS, CELL * 3), [bump, b] = canvas(CELL * COLS, CELL * 3);
  b.fillStyle = "#fff"; b.fillRect(0, 0, bump.width, bump.height);
  for (let i = 0; i < 12; i++) marble(g, (i % COLS) * CELL, Math.floor(i / COLS) * CELL, CELL, i < 10 ? p : { ...p, base: p.edge });
  D10.forEach((f, i) => {
    const cx = (i % COLS) * CELL + CELL / 2, cy = Math.floor(i / COLS) * CELL + CELL / 2;
    const text = tens ? `${f.value}0` : `${f.value}`;
    for (const [ctx, fill] of [[g, p.mark], [b, "#444"]] as const) {
      ctx.fillStyle = fill; ctx.font = `600 ${tens ? 74 : 92}px "Libre Franklin Variable", sans-serif`;
      ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
      ctx.fillText(text, cx, cy + (tens ? 24 : 30));
      if (!tens && (f.value === 6 || f.value === 9)) ctx.fillRect(cx - 22, cy + 42, 44, 7);
    }
  });
  for (let t = 0; t < pos.count; t += 3) {
    const n: Vec = [normal.getX(t), normal.getY(t), normal.getZ(t)];
    const i = D10.findIndex((f) => dot(f.n, n) > 0.999);
    for (let v = t; v < t + 3; v++) {
      const cell = i < 0 ? 10 : i;
      let u = 0.5, w = 0.5;
      if (i >= 0) {
        const f = D10[i], at: Vec = [pos.getX(v) - f.centre[0], pos.getY(v) - f.centre[1], pos.getZ(v) - f.centre[2]];
        u = 0.5 + dot(at, cross(f.up, f.n)) / SPAN; w = 0.5 + dot(at, f.up) / SPAN;
      }
      uvs[v * 2] = ((cell % COLS) + u) / COLS;
      uvs[v * 2 + 1] = 1 - (Math.floor(cell / COLS) + 1 - w) / 3;
    }
  }
  geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  return new THREE.Mesh(geometry, resin(texture(col, true), texture(bump, false)));
}

export function buildDice(theme: "light" | "dark") {
  const p = PAINT[theme];
  return { d6: buildD6(p.die), d10: buildD10(p.die, false), tens: buildD10(p.tens, true) };
}
export type DieSet = ReturnType<typeof buildDice>;
