import { approach, clamp, program, stage, touch } from './runtime';
import type { Palette } from './theme';
import { light } from './light';
import { material } from './material';
import { space } from './space';

export function mount(section: HTMLElement, fallback: (on: boolean) => void) {
  const hosts = [...section.querySelectorAll<HTMLElement>('.box')];
  const bars = [...section.querySelectorAll<HTMLElement>('.gap')].map(el => Number(el.style.getPropertyValue('--g')));
  const shared = document.createElement('canvas');
  shared.setAttribute('aria-hidden', 'true');
  const sources = [light, material, space(bars)];
  stage(shared, hosts, (gl, wake, signal) => {
    const views = hosts.map((host, i) => {
      const scene = program(gl, sources[i]);
      const canvas = host.querySelector('canvas')!;
      const ctx = canvas.getContext('2d', { alpha: false });
      if (!ctx) throw Error('Canvas');
      let x = 0, y = 0, strength = 0, targetX = 0, targetY = 0, goal = 0;
      let visible = false, seen = false, swipe = 0, scroll = 0;
      let sweep: number | undefined;
      const invalidate = () => wake(i);
      const clock = () => .42 * Math.sin(performance.now() / 48000);

      function followScroll() {
        if (!visible || (i !== 0 && seen)) return;
        const rect = host.getBoundingClientRect();
        const offset = innerHeight / 2 - rect.top - rect.height / 2;
        if (i === 0) {
          scroll = clamp(offset * 2 / (innerHeight + rect.height));
          targetX = clamp(scroll + swipe);
        } else if (Math.abs(offset) < innerHeight * .2) {
          seen = true;
          goal = 1;
          if (i === 1) sweep = performance.now();
        }
        invalidate();
      }

      if (touch) {
        let originX = 0, originY = 0, base = 0, down = false, horizontal = false;
        host.addEventListener('pointerdown', event => {
          if (!event.isPrimary) return;
          originX = event.clientX;
          originY = event.clientY;
          base = swipe;
          down = true;
          horizontal = false;
        }, { signal });
        host.addEventListener('pointermove', event => {
          if (!down || !event.isPrimary) return;
          const dx = event.clientX - originX, dy = event.clientY - originY;
          if (!horizontal) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) < 5) return;
            if (Math.abs(dx) <= Math.abs(dy) * 1.2) { down = false; return; }
            horizontal = true;
            // 触屏的隐式指针捕获会持续到松手或浏览器接管纵向滚动。
          }
          seen = true;
          sweep = undefined;
          goal = 1;
          swipe = clamp(base + dx * (i === 0 ? .75 : 2.5) / host.clientWidth);
          targetX = clamp(scroll + swipe);
          invalidate();
        }, { signal });
        const end = () => { down = false; };
        host.addEventListener('pointerup', end, { signal });
        host.addEventListener('pointercancel', end, { signal });
        addEventListener('scroll', followScroll, { passive: true, signal });
        addEventListener('resize', followScroll, { signal });
      } else {
        host.addEventListener('pointermove', e => {
          const rect = host.getBoundingClientRect();
          targetX = clamp(2 * (e.clientX - rect.left) / rect.width - 1);
          targetY = clamp(1 - 2 * (e.clientY - rect.top) / rect.height);
          goal = 1;
          invalidate();
        }, { signal });
        host.addEventListener('pointerleave', () => {
          goal = targetY = 0;
          targetX = i === 0 ? clock() : 0;
          invalidate();
        }, { signal });
      }

      function paint(colors: Palette) {
        if (canvas.width !== shared.width || canvas.height !== shared.height) {
          canvas.width = shared.width;
          canvas.height = shared.height;
        }
        scene.use(colors, x, y, strength);
        scene.draw();
        ctx!.drawImage(shared, 0, 0);
        host.classList.add('ready');
      }
      let timer = 0, palette: Palette | undefined;
      const stop = () => clearInterval(timer);
      signal.addEventListener('abort', stop);
      return {
        visible(on: boolean) {
          visible = on;
          if (touch) followScroll();
          if (!touch && i === 0) {
            stop();
            // 按墙钟低频取样，静止时不维持动画帧循环。
            if (on && !goal) targetX = clock();
            if (on) timer = window.setInterval(() => {
              if (!goal && x === targetX && palette && !palette.night && !document.hidden) {
                x = targetX = clock();
                paint(palette);
              }
            }, 1000);
          }
        },
        draw(time: number, colors: Palette, steps: number) {
          if (sweep !== undefined) {
            const t = Math.min(1, Math.max(0, (time - sweep) / 950));
            targetX = -.82 * Math.sin(2 * Math.PI * t);
            if (t === 1) { sweep = undefined; targetX = 0; }
          }
          x = approach(x, targetX, steps);
          y = approach(y, targetY, steps);
          strength = approach(strength, goal, steps, i === 2 ? .08 : .1);
          palette = colors;
          paint(colors);
          return x !== targetX || y !== targetY || strength !== goal || sweep !== undefined;
        },
      };
    });
    fallback(false);
    return views;
  }, () => {
    hosts.forEach(host => host.classList.remove('ready'));
    fallback(true);
  });
}
