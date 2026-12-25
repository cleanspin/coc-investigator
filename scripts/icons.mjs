// Regenerates the PNG icons from public/favicon.svg: node scripts/icons.mjs
import { readFileSync } from "node:fs";
import sharp from "sharp";
const svg = readFileSync("public/favicon.svg");
const make = async (file, size, fill) => {
  const inner = Math.round(size * fill);
  const die = await sharp(svg, { density: 1200 }).resize(inner, inner).png().toBuffer();
  await sharp({ create: { width: size, height: size, channels: 4, background: "#d3dfd0" } })
    .composite([{ input: die }]).png().toFile(`public/${file}`);
};
await Promise.all([make("icon-192.png", 192, 0.92), make("icon-512.png", 512, 0.92), make("icon-maskable-512.png", 512, 0.7), make("apple-touch-icon.png", 180, 0.86)]);
