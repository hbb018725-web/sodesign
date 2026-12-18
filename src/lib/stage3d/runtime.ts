import { theme, type Palette } from './theme';

export const touch = matchMedia('(hover: none), (pointer: coarse)').matches;
export const clamp = (x: number) => Math.max(-1, Math.min(1, x));
// 以 60 Hz 为基准，低帧率下也在相同时间内收敛。
export const approach = (x: number, goal: number, steps: number, k = .1) =>
  Math.abs(x - goal) < .001 ? goal : goal + (x - goal) * (1 - k) ** steps;

// 正交射线由片元坐标生成。全屏三角形无需网格、纹理或离屏后处理。
const vertex = `#version 300 es
void main() {
  gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 0., 1.);
}`;
const fragment = `#version 300 es
precision highp float;
uniform vec2 resolution, motion;
uniform float engage, night, angle;
uniform vec3 bg, surface, fg, soft, dotColor, lineColor, beam;
out vec4 color;
vec3 shade(vec2 uv);
void main() { color = vec4(shade(gl_FragCoord.xy / resolution), 1.); }
`;

export function program(gl: WebGL2RenderingContext, source: string) {
  const handle = gl.createProgram()!;
  for (const [type, code] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment + source]] as const) {
    const shader = gl.createShader(type)!;
    // 部分内置浏览器会连注释一起检查着色器字符集。
    gl.shaderSource(shader, code.replace(/\/\/[^\n]*/g, ''));
    gl.compileShader(shader);
    gl.attachShader(handle, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(handle);
  if (!gl.getProgramParameter(handle, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(handle) || 'WebGL');
  const uniform = (name: string) => gl.getUniformLocation(handle, name);
  const palette = ['bg', 'surface', 'fg', 'soft', 'dotColor', 'lineColor', 'beam'].map(uniform);
  const [size, motion, engage, night, angle] = ['resolution', 'motion', 'engage', 'night', 'angle'].map(uniform);
  function use(colors: Palette, x: number, y: number, strength = 0) {
    gl.useProgram(handle);
    gl.uniform2f(size, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.uniform2f(motion, x, y);
    gl.uniform1f(engage, strength);
    palette.forEach((loc, i) => gl.uniform3fv(loc, colors.rgb, i * 3, 3));
    gl.uniform1f(night, colors.night);
    gl.uniform1f(angle, colors.angle * Math.PI / 180);
  }
  return { use, uniform, draw: () => gl.drawArrays(gl.TRIANGLES, 0, 3) };
}

type View = {
  draw: (time: number, colors: Palette, steps: number) => boolean;
  visible?: (on: boolean) => void;
};
type Setup = (gl: WebGL2RenderingContext, wake: (i?: number) => void, signal: AbortSignal) => View[];

// 同一组画框大小相同，只有可见且数据改变的画框才绘制。
export function stage(canvas: HTMLCanvasElement, hosts: HTMLElement[], setup: Setup, fallback: () => void) {
  const life = new AbortController();
  const { signal } = life;
  let raf = 0, last = 0, sampleAt = 0, samples = 0, slow = 0;
  let width = innerWidth, height = innerHeight, resize = true;
  let dpr = Math.min(devicePixelRatio, touch ? 1.5 : 2);
  const visible = hosts.map(() => false), dirty = hosts.map(() => true);
  let views: View[] = [];
  const observer = new IntersectionObserver(entries => {
    for (const e of entries) {
      const i = hosts.indexOf(e.target as HTMLElement);
      visible[i] = e.isIntersecting;
      views[i].visible?.(visible[i] && !document.hidden);
      dirty[i] = true;
    }
    schedule();
  });

  function cancel() {
    cancelAnimationFrame(raf);
    raf = last = 0;
    if (document.hidden || !visible.some(Boolean)) sampleAt = 0;
  }
  function stop() {
    if (signal.aborted) return;
    life.abort();
    observer.disconnect();
    cancel();
    fallback();
  }
  function schedule() {
    if (document.hidden || signal.aborted || !dirty.some((v, i) => v && visible[i])) cancel();
    else if (!raf) raf = requestAnimationFrame(frame);
  }
  function wake(index?: number) {
    if (index === undefined) dirty.fill(true);
    else dirty[index] = true;
    schedule();
  }
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power' });
  if (!gl) return stop();
  const read = theme(() => wake(), signal);

  function frame(time: number) {
    raf = 0;
    if (document.hidden || signal.aborted) return;
    try {
      const elapsed = time - sampleAt;
      const steps = last ? (time - last) * .06 : 1;
      if (sampleAt && elapsed < 250 && samples < 30) {
        if (elapsed > 40) slow++;
        if (++samples === 30 && slow >= 20) {
          dpr *= .7;
          resize = true;
        }
      }
      sampleAt = last = time;
      if (resize) {
        const rect = hosts[0].getBoundingClientRect();
        canvas.width = Math.max(1, Math.floor(rect.width * dpr));
        canvas.height = Math.max(1, Math.floor(rect.height * dpr));
        gl!.viewport(0, 0, canvas.width, canvas.height);
        dirty.fill(true);
        resize = false;
      }
      const { colors, changing } = read(time);
      views.forEach((view, i) => {
        if (visible[i] && dirty[i]) dirty[i] = view.draw(time, colors, steps) || changing;
      });
      schedule();
    } catch { stop(); }
  }
  try {
    canvas.addEventListener('webglcontextlost', stop, { signal });
    views = setup(gl, wake, signal);
    hosts.forEach(el => observer.observe(el));
    document.addEventListener('visibilitychange', () => {
      views.forEach((view, i) => view.visible?.(visible[i] && !document.hidden));
      wake();
    }, { signal });
    addEventListener('resize', () => {
      if (width === innerWidth && Math.abs(height - innerHeight) <= 80) return;
      width = innerWidth;
      height = innerHeight;
      resize = true;
      wake();
    }, { signal });
    matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', stop, { signal });
  } catch { stop(); }
}
