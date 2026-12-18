// SVG 和模型共用同一条时间轴，也共用浏览器测得的曲线弧长。
export interface StoryFrame {
  p: number;
  walls: number[];
  x: number;
  y: number;
  trail: number;
  ring: number;
  light: number;
}

export function mountStory(root: HTMLElement) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const walls = [...root.querySelectorAll<SVGPathElement>('[data-w]')];
  const sPath = root.querySelector<SVGPathElement>('[data-s]')!;
  const oPath = root.querySelector<SVGPathElement>('[data-o]')!;
  const routeEl = root.querySelector<SVGPathElement>('[data-route]')!;
  const dot = root.querySelector<SVGCircleElement>('[data-dot]')!;
  const beam = root.querySelector<SVGGElement>('[data-beam]')!;
  const scenes = [...root.querySelectorAll<HTMLElement>('[data-scene]')];
  const total = routeEl.getTotalLength();
  // 路线的三段：中央→S 下端；S；S 上端→右上角
  const tmp = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  tmp.setAttribute('d', 'M 60 60 C 52 64 40 66 37 73');
  const lenA = tmp.getTotalLength();
  const lenS = sPath.getTotalLength();

  // 此刻的光：按访客本地时间决定照进来的角度和颜色
  const h = new Date().getHours() + new Date().getMinutes() / 60;

  const dayT = Math.min(1, Math.max(0, (h - 6) / 13));
  const cn = ['十二', '一', '两', '三', '四', '五', '六', '七', '八', '九', '十', '十一'];
  const hr = Math.floor(h);
  const period = hr < 5 ? '凌晨' : hr < 9 ? '早上' : hr < 12 ? '上午' : hr < 13 ? '中午' : hr < 18 ? '下午' : hr < 20 ? '傍晚' : '夜里';
  const nowEl = root.querySelector<HTMLElement>('[data-now]');
  const scheme = matchMedia('(prefers-color-scheme: dark)');
  function lighting() {
    const selected = document.documentElement.dataset.theme;
    const night = selected ? selected === 'dark' : scheme.matches;
    const angle = night ? 8 : -26 + 52 * dayT;
    const tone = night ? 'lamp' : dayT < .2 ? 'morning' : dayT < .75 ? 'noon' : 'evening';
    root.style.setProperty('--night', night ? '1' : '0');
    root.style.setProperty('--angle', String(angle));
    root.style.setProperty('--beam', `var(--${tone})`);
    beam.setAttribute('transform', `rotate(${angle.toFixed(1)} 102 92)`);
    beam.querySelector('polygon')!.setAttribute('points', night
      ? '76,83 102,82 111,80 111,105 102,102 76,101' : '102,82 102,102 40,112 24,64');
    root.querySelector('#beam-g')!.setAttribute('x2', night ? '112' : '34');
    if (nowEl) nowEl.textContent = night
      ? `${period}${cn[hr % 12]}点。屋里的灯亮着。`
      : `${period}${cn[hr % 12]}点。天光落在屋里。`;
  }
  lighting();
  document.addEventListener('sd:theme', lighting);
  scheme.addEventListener?.('change', lighting);

  const seg = (p: number, a: number, b: number) => Math.min(1, Math.max(0, (p - a) / (b - a)));
  const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const cuts = [0, 0.1, 0.32, 0.49, 0.68, 0.88];
  let cur = 0, shown = 0, target = 0, raf = 0, last = 0;
  let render: (() => void) | undefined;
  const state: StoryFrame = { p: 0, walls: [0, 0, 0, 0], x: 60, y: 60, trail: 0, ring: 0, light: 0 };

  const draw = (time: number) => {
    raf = 0;
    if (document.hidden) return;
    const steps = last ? Math.max(1, time - last) * .06 : 1;
    shown += (target - shown) * (reduce.matches ? 1 : 1 - .88 ** steps);
    if (Math.abs(target - shown) < 0.0004) shown = target;
    const p = shown;
    const ws = [[0.1, 0.16], [0.16, 0.21], [0.21, 0.26], [0.26, 0.31]];
    // 线头有圆角/方角，长度为 0 时也会画出一个点，所以没开始画的线直接隐藏
    const line = (el: SVGPathElement, t: number) => { el.style.strokeDashoffset = String(1 - t); el.style.opacity = t > 0.002 ? '1' : '0'; };
    state.p = p;
    state.walls = ws.map(([a, b]) => ease(seg(p, a, b)));
    walls.forEach((w, i) => line(w, state.walls[i]));
    root.style.setProperty('--room-o', ease(seg(p, 0.2, 0.33)).toFixed(3));
    root.style.setProperty('--dim-o', (seg(p, 0.22, 0.3) * (1 - seg(p, 0.46, 0.52))).toFixed(3));
    state.light = ease(seg(p, 0.33, 0.45));
    root.style.setProperty('--beam-o', (state.light * (1 - 0.35 * seg(p, 0.5, 0.6))).toFixed(3));
    // 在「路」走完 S，「空」稍停，「素」回到右上角。二维降级沿用原节奏。
    const walk = render
      ? lenA * ease(seg(p, .49, .55)) + lenS * ease(seg(p, .55, .685))
        + (total - lenA - lenS) * ease(seg(p, .86, .935))
      : ease(seg(p, .5, .92)) * total;
    const pt = routeEl.getPointAtLength(walk);
    dot.setAttribute('cx', pt.x.toFixed(2));
    dot.setAttribute('cy', pt.y.toFixed(2));
    state.x = pt.x;
    state.y = pt.y;
    state.trail = seg(walk, lenA, lenA + lenS);
    state.ring = ease(seg(p, 0.7, 0.82));
    line(sPath, state.trail);
    line(oPath, state.ring);
    render?.();
    root.style.setProperty('--void-o', (seg(p, 0.76, 0.86) * (1 - 0.6 * seg(p, 0.9, 1))).toFixed(3));
    root.style.setProperty('--word-o', seg(p, 0.9, 0.98).toFixed(3));
    root.style.setProperty('--hint-o', (1 - seg(p, 0, 0.04)).toFixed(3));
    let n = 0;
    cuts.forEach((c, i) => { if (p >= c) n = i; });
    if (n !== cur) {
      cur = n;
      scenes.forEach((s, i) => s.classList.toggle('is-on', i === n));
    }
    last = shown === target ? 0 : time;
    if (shown !== target) raf = requestAnimationFrame(draw);
  };
  const read = () => {
    const r = root.getBoundingClientRect();
    target = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - innerHeight)));
    if (r.bottom <= 0 || r.top >= innerHeight || document.hidden) {
      cancelAnimationFrame(raf);
      raf = last = 0;
      if (target !== shown && !document.hidden) {
        shown = target;
        draw(performance.now());
      }
    } else if (!raf) raf = requestAnimationFrame(draw);
  };
  root.classList.add('is-live');
  addEventListener('scroll', read, { passive: true });
  addEventListener('resize', read);
  document.addEventListener('visibilitychange', read);
  read();
  shown = target;

  if (!reduce.matches && 'IntersectionObserver' in window) {
    const start = async () => {
      if (reduce.matches) return;
      const { mount } = await import('../lib/stage3d/brand');
      if (!reduce.matches) mount(root, sPath, state, callback => {
        render = callback;
        read();
      });
    };
    const load = () => { start().catch(() => {}); };
    if ('requestIdleCallback' in window) window.requestIdleCallback(load);
    else setTimeout(load, 120);
  }
}
