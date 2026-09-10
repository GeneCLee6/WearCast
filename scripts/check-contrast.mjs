// Verify the DESIGN.md colour tokens against WCAG AA (4.5:1 for body text, 3:1 for large text).
// Run with: npm run contrast. Always rerun after a colour change, so a visual tweak cannot quietly
// break the accessibility requirement.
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
check('text-primary on surface-base', '#0F172A', '#EEF3FB');
check('text-secondary on surface-raised', '#475569', '#FFFFFF');
check('text-muted on surface-raised', '#5B6878', '#FFFFFF');
check('text-muted on surface-base', '#5B6878', '#EEF3FB');
check('accent on surface-raised', '#0B6FCE', '#FFFFFF');
check('accent-contrast on accent', '#FFFFFF', '#0B6FCE');
check('accent-warm on surface-raised', '#C2410C', '#FFFFFF');
check('danger on surface-raised', '#B42318', '#FFFFFF');

console.log('\n=== Dark mode ===');
check('text-primary on surface-raised', '#E8EEF9', '#141B2F');
check('text-primary on surface-base', '#E8EEF9', '#080C18');
check('text-secondary on surface-raised', '#A7B4CC', '#141B2F');
check('text-muted on surface-raised', '#8593AE', '#141B2F');
check('accent on surface-raised', '#4FB0FF', '#141B2F');
check('accent-contrast on accent', '#06121F', '#4FB0FF');
check('accent-warm on surface-raised', '#FB923C', '#141B2F');
check('danger on surface-raised', '#FF9C8F', '#141B2F');

// Weather cards always use white text, so the lightest end of each gradient is the risky one.
console.log('\n=== White text on the lightest stop of each weather gradient ===');
for (const [name, hex] of [
  // Light
  ['clear-day (from)', '#0077C8'],
  ['clear-day (to)', '#004E96'],
  ['cloudy (from)', '#4E6699'],
  ['cloudy (to)', '#2E3C63'],
  ['partly-cloudy (from)', '#12718F'],
  ['partly-cloudy (to)', '#0E4C6E'],
  ['thunderstorm (from)', '#4C1D95'],
  ['thunderstorm (to)', '#251046'],
  ['fog (from)', '#5A5E6B'],
  ['fog (to)', '#3A3D47'],
  ['windy (from)', '#0F6B5C'],
  ['windy (to)', '#08453B'],
  ['rain (from)', '#1E40AF'],
  ['rain (to)', '#172554'],
  ['night (from)', '#3B1E6E'],
  ['night (to)', '#150B2E'],
  ['sunset (from)', '#C2410C'],
  ['sunset (to)', '#7C2D12'],
  ['snow (from)', '#3E6E96'],
  ['snow (to)', '#274A6B'],
  // Dark
  ['dark clear-day (from)', '#0B4C86'],
  ['dark cloudy (from)', '#2B3658'],
  ['dark partly-cloudy (from)', '#0D4C63'],
  ['dark thunderstorm (from)', '#2E1065'],
  ['dark fog (from)', '#33363F'],
  ['dark windy (from)', '#0A4438'],
  ['dark rain (from)', '#1B2F86'],
  ['dark night (from)', '#2E1B5E'],
  ['dark sunset (from)', '#7A2A10'],
  ['dark snow (from)', '#24486B'],
]) {
  check(name, '#FFFFFF', hex);
}

console.log(failures === 0 ? '\nAll contrast checks passed.' : `\n${failures} contrast check(s) FAILED.`);
process.exit(failures === 0 ? 0 : 1);
