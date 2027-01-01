// Generates the macOS menu-bar template icons from the HORIZON brand mark:
// a minimal geometric "H" with the crossbar resting on the horizon line
// (a small dot on the right stands for the router). Black glyph + alpha so
// the menu bar tints it for light and dark; 16 px and 32 px (@2x).
import sharp from 'sharp';
import { writeFileSync } from 'node:fs';

const svg = (size) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 32 32">
  <g fill="#000">
    <rect x="7" y="5" width="3.4" height="22" rx="1.7"/>
    <rect x="21.6" y="5" width="3.4" height="22" rx="1.7"/>
    <rect x="10.4" y="14.3" width="11.2" height="3.4"/>
    <circle cx="25.6" cy="8.2" r="2.2"/>
  </g>
</svg>`;

for (const [size, name] of [[16, 'assets/trayTemplate.png'], [32, 'assets/trayTemplate@2x.png']]) {
  const png = await sharp(Buffer.from(svg(size))).png().toBuffer();
  writeFileSync(name, png);
  console.log(name, png.length, 'bytes');
}
