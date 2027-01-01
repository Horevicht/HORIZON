// Generates the macOS menu-bar template icons (black glyph + alpha, tinted by
// the menu bar) from the HORIZON brand mark: a bridge silhouette (two towers,
// suspension curve, deck) on a 32-unit grid, so the 16 px mark stays crisp.
import sharp from 'sharp';
import { writeFileSync } from 'node:fs';

const svg = (size) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 32 32">
  <g fill="none" stroke="#000" stroke-linecap="round" stroke-linejoin="round">
    <path d="M2 18 Q9 10 16 18 T30 18" stroke-width="2.6"/>
    <path d="M4 22 Q10 17 16 22 T28 22" stroke-width="2.2"/>
    <path d="M8 3 V27 M24 3 V27" stroke-width="3"/>
    <path d="M3 27 H29" stroke-width="2.6"/>
  </g>
  <g fill="#000">
    <rect x="5.5" y="2" width="5" height="3" rx="1.5"/>
    <rect x="21.5" y="2" width="5" height="3" rx="1.5"/>
  </g>
</svg>`;

for (const [size, name] of [[16, 'desktop/assets/trayTemplate.png'], [32, 'desktop/assets/trayTemplate@2x.png']]) {
  const png = await sharp(Buffer.from(svg(size))).png().toBuffer();
  writeFileSync(name, png);
  console.log(name, png.length, 'bytes');
}
