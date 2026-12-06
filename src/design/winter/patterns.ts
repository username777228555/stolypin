import gzhelRaw from './gzhel-pattern.svg?raw';
import khokhlomaRaw from './khokhloma-pattern.svg?raw';

/**
 * Encode SVG patterns as inline data URIs so they never depend on relative CSS URL
 * resolution inside Vite's extracted `dist/assets/*.css` bundle or Android WebView.
 */
function toCssSvgUrl(svg: string): string {
  const compact = svg
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\s+/g, ' ')
    .replace(/> </g, '><')
    .trim();
  return `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(compact)}")`;
}

/**
 * Светлый фарфор Гжели: глубокий королевский кобальт и нежная лазурь.
 */
export const GZHEL_BG = toCssSvgUrl(gzhelRaw);

/**
 * Ночная Гжель: светящийся морозный фарфор и серебристая лазурь на сапфировом небе
 * (без мутного CSS-фильтра brightness).
 */
const gzhelDarkSvg = gzhelRaw
  .replaceAll('#1b469e', '#86beff')
  .replaceAll('#3569cc', '#5b9cf2')
  .replaceAll('#4276d6', '#a8d1ff')
  .replaceAll('#5b8ce6', '#cde3ff');
export const GZHEL_DARK_BG = toCssSvgUrl(gzhelDarkSvg);

/**
 * Чёрнолаковая Хохлома: сусальное золото, киноварь и травяная зелень.
 */
export const KHOKHLOMA_BG = toCssSvgUrl(khokhlomaRaw);

/**
 * Светлая берестяная Хохлома: тёплое старинное золото, приглушённая киноварь и шалфей
 * (узор читается тонкой филигранью и не спорит с текстом на светлом пергаменте).
 */
const khokhlomaLightSvg = khokhlomaRaw
  .replaceAll('#0c0907', '#4a2b12')
  .replaceAll('#e6b338', '#c68a1a')
  .replaceAll('#f5cb52', '#daa12e')
  .replaceAll('#d92b1e', '#b83224')
  .replaceAll('#68a63c', '#4d8236');
export const KHOKHLOMA_LIGHT_BG = toCssSvgUrl(khokhlomaLightSvg);
