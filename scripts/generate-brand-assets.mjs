// Generates brand PNG assets from src/app/icon.svg at build time so binary
// files do not need to be committed. Run automatically via prebuild.
import sharp from "sharp";
import { readFileSync } from "node:fs";

const svg = readFileSync(new URL("../src/app/icon.svg", import.meta.url));
const targets = [
  ["public/favicon-16x16.png", 16],
  ["public/favicon-32x32.png", 32],
  ["public/favicon-48x48.png", 48],
  ["public/icon-192.png", 192],
  ["public/icon-512.png", 512],
  ["public/maskable-512.png", 512],
  ["src/app/apple-icon.png", 180],
];
for (const [path, size] of targets) {
  await sharp(svg, { density: 300 }).resize(size, size).png().toFile(path);
}
// Social preview 1200x630: emblem left, wordmark right.
const emblem = await sharp(svg, { density: 300 }).resize(240, 240).png().toBuffer();
const textSvg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
  <rect width="1200" height="630" fill="#12100c"/>
  <rect x="28" y="28" width="1144" height="574" fill="none" stroke="#E2BF78" stroke-width="2"/>
  <text x="390" y="290" font-family="Georgia, serif" font-size="92" font-weight="700" fill="#E2BF78">EHAB GOLD</text>
  <text x="394" y="365" font-family="Georgia, serif" font-size="34" fill="#f0e6d2">Luxury Gold &amp; Jewelry</text>
</svg>`);
await sharp(textSvg)
  .composite([{ input: emblem, left: 90, top: 195 }])
  .png()
  .toFile("public/og-image.png");
console.log("brand assets generated");
