// 颜色在 sRGB 内插值，直接交给 sRGB 画布。--line 带透明度，先叠到纸面。
const tokens = ['bg', 'surface', 'fg', 'fg-soft', 'dot', 'line', 'beam'];
export type Palette = { rgb: number[]; night: number; angle: number };

function components(color: string) {
  if (color.startsWith('#')) return color.slice(1).match(/../g)!.map(x => parseInt(x, 16) / 255);
  return color.match(/[\d.]+/g)!.map((x, i) => Number(x) / (i === 3 ? 1 : 255));
}

function palette(): Palette {
  const css = getComputedStyle(document.querySelector<HTMLElement>('[data-bs]')!);
  const rgb = tokens.map(key => components(css.getPropertyValue('--' + key).trim()));
  const alpha = rgb[5].pop()!;
  rgb[5] = rgb[5].map((c, i) => c * alpha + rgb[1][i] * (1 - alpha));
  return { rgb: rgb.flat(), night: Number(css.getPropertyValue('--night')), angle: Number(css.getPropertyValue('--angle')) };
}

export function theme(wake: () => void, signal: AbortSignal) {
  let to = palette(), from = to, start = -Infinity;
  const read = (time: number) => {
    const t = Math.min(1, Math.max(0, (time - start) / 600));
    if (t === 1) return { colors: to, changing: false };
    const mix = (a: number, b: number) => b + (a - b) * (1 - t) ** 4;
    const rgb = to.rgb.map((c, i) => mix(from.rgb[i], c));
    // 切换中的纸面也和页面逐帧同色，包括连续反向切换。
    rgb.splice(0, 3, ...components(getComputedStyle(document.body).backgroundColor).slice(0, 3));
    const colors = { rgb, night: mix(from.night, to.night), angle: mix(from.angle, to.angle) };
    return { colors, changing: true };
  };
  const change = () => {
    const time = performance.now();
    from = read(time).colors;
    to = palette();
    start = time;
    wake();
  };
  document.addEventListener('sd:theme', change, { signal });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', change, { signal });
  return read;
}
