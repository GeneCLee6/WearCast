// 由 public/favicon.svg 產生 PWA 需要的多尺寸 PNG icon。
// 執行方式：npm run icons（只有在改動 favicon.svg 時才需要重跑，產物已 commit 進版本控制）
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
  // maskable icon 需要留安全邊距，避免在 Android 圓形遮罩下被裁掉重要內容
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
