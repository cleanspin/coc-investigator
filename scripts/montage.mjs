// Tiles screenshots side by side: node scripts/montage.mjs <out.png> <height> <files...>
import sharp from "sharp";
const [out, h, ...files] = process.argv.slice(2);
const tiles = await Promise.all(files.map((f) => sharp(f).resize({ height: +h }).png().toBuffer({ resolveWithObject: true })));
let x = 0;
const composite = tiles.map((t) => { const at = { input: t.data, left: x, top: 0 }; x += t.info.width + 8; return at; });
await sharp({ create: { width: x, height: +h, channels: 3, background: "#888" } }).composite(composite).png().toFile(out);
