// Generate the multi-size PWA PNG icons from public/favicon.svg.
// Run with: npm run icons. Only needed after editing favicon.svg - the outputs are committed.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = await readFile(resolve(root, 'public/favicon.svg'));
const outDir = resolve(root, 'public/icons');

await mkdir(outDir, { recursive: true });

const targets = [
  { file: 'icon-192.png', size: 192, padding: 0 },
  { file: 'icon-512.png', size: 512, padding: 0 },
  // A maskable icon needs safe padding, or Android's circular mask crops the important part
  { file: 'icon-512-maskable.png', size: 512, padding: 0.1 },
  { file: 'apple-touch-icon.png', size: 180, padding: 0 },
];

for (const { file, size, padding } of targets) {
  const inner = Math.round(size * (1 - padding * 2));
  const offset = Math.round((size - inner) / 2);

  const rendered = await sharp(source, { density: 512 }).resize(inner, inner).png().toBuffer();
  const output = await sharp({
    create: { width: size, height: size, channels: 4, background: '#0288D1' },
  })
    .composite([{ input: rendered, top: offset, left: offset }])
    .png()
    .toBuffer();

  await writeFile(resolve(outDir, file), output);
  console.log(`generated public/icons/${file} (${size}x${size})`);
}
