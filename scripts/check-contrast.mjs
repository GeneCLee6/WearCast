// 檢查 DESIGN.md 色票是否符合 WCAG AA（一般文字 ≥ 4.5:1，大字 ≥ 3:1）。
// 執行方式：npm run contrast（改配色時務必重跑，避免視覺調整不小心破壞無障礙需求）
const lin = (c) => {
  c /= 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
};

const luminance = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
};

const ratio = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

let failures = 0;

const check = (name, fg, bg, need = 4.5) => {
  const r = ratio(fg, bg);
  const ok = r >= need;
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${r.toFixed(2)}:1 (need ${need})  ${name}  ${fg} on ${bg}`);
};

console.log('=== Light mode ===');
check('text-primary on surface-raised', '#0F172A', '#FFFFFF');
check('text-primary on surface-base', '#0F172A', '#F2F5F9');
check('text-secondary on surface-raised', '#475569', '#FFFFFF');
check('text-muted on surface-raised', '#5B6878', '#FFFFFF');
check('text-muted on surface-base', '#5B6878', '#F2F5F9');
check('accent on surface-raised', '#0369A1', '#FFFFFF');
check('accent-contrast on accent', '#FFFFFF', '#0369A1');
check('danger on surface-raised', '#B42318', '#FFFFFF');

console.log('\n=== Dark mode ===');
check('text-primary on surface-raised', '#E8EEF9', '#141C2E');
check('text-primary on surface-base', '#E8EEF9', '#0B1220');
check('text-secondary on surface-raised', '#A7B4CC', '#141C2E');
check('text-muted on surface-raised', '#8593AE', '#141C2E');
check('accent on surface-raised', '#56B6F5', '#141C2E');
check('accent-contrast on accent', '#06121F', '#56B6F5');
check('danger on surface-raised', '#FF9C8F', '#141C2E');

// 天氣漸層卡片一律使用白色文字，因此漸層「最亮的那一端」才是最危險的地方。
console.log('\n=== White text on the lightest stop of each weather gradient ===');
for (const [name, hex] of [
  ['clear-day (from)', '#1C7CB8'],
  ['clear-day (to)', '#0F4F80'],
  ['cloudy (from)', '#61738C'],
  ['cloudy (to)', '#42536B'],
  ['rain (from)', '#3A4BA0'],
  ['rain (to)', '#212C6B'],
  ['night (from)', '#2C2A4A'],
  ['night (to)', '#12112B'],
  ['sunset (from)', '#B35F17'],
  ['sunset (to)', '#8C420F'],
  ['snow (from)', '#54718C'],
  ['snow (to)', '#3B5266'],
]) {
  check(name, '#FFFFFF', hex);
}

console.log(failures === 0 ? '\nAll contrast checks passed.' : `\n${failures} contrast check(s) FAILED.`);
process.exit(failures === 0 ? 0 : 1);
