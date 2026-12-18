import type { StoryFrame } from '../../scripts/brand-story';
import { approach, clamp, program, stage, touch } from './runtime';

const house = /* glsl */ `
// 模型单位沿用 SVG，x 向右、y 向下，纸面为 z = 0。
uniform vec4 walls, camera;
uniform vec2 person;
uniform float solid, trail, ring, lightOn;
uniform vec2 path[81];

float ink(float distanceToInk, float pixel) {
  return clamp(.5 - distanceToInk / pixel, 0., 1.);
}

float route(vec2 p) {
  if (trail == 0. || p.x < 36. || p.x > 56. || p.y < 34. || p.y > 82.) return 100.;
  float d = 100.;
  for (int i = 0; i < 80; ++i) {
    float limit = trail * 80. - float(i);
    if (limit <= 0.) break;
    vec2 a = p - path[i], v = path[i+1] - path[i];
    float t = clamp(dot(a, v) / dot(v, v), 0., min(1., limit));
    vec2 off = a - t * v;
    d = min(d, dot(off, off));
  }
  return sqrt(d);
}

// 从接收点反投到右墙，检查射线穿过开口的位置与高度。
float aperture(vec3 p) {
  float reach = 102. - p.x;
  float y = p.y + reach * tan(angle);
  float z = p.z + reach * .165;
  float penumbra = .6 + abs(reach) * .045;
  float edge = max(abs(y - 92.) - 9., z - 17.);
  return 1. - smoothstep(-penumbra, penumbra, edge);
}

// 从纸面向镜头求交，取最高的可见墙面。四条轴线始终与原图同位。
void wall(vec2 p, vec3 view, vec2 mid, vec2 size, float rise, float px,
          inout float depth, inout vec3 color, inout float contact) {
  if (rise < .001) return;
  vec2 off = p - mid;
  vec2 edge = abs(off) - size;
  contact = min(contact, length(max(edge, 0.)) + (1. - rise) * 5.);
  vec3 extent = vec3(size, 8.5 * rise * solid);
  vec3 origin = vec3(off, -extent.z);
  vec3 safeView = mix(view, vec3(.00001), lessThan(abs(view), vec3(.00001)));
  vec3 a = (-extent - origin) / safeView, b = (extent - origin) / safeView;
  vec3 farSide = max(a,b), nearSide = min(a,b);
  float farT = min(farSide.x, min(farSide.y, farSide.z));
  float nearT = max(nearSide.x, max(nearSide.y, nearSide.z));
  if (farT < nearT || farT < depth) return;
  depth = farT;
  vec3 n = step(farSide, vec3(farT)) * sign(safeView);
  vec3 pos = vec3(p, 0.) + view * farT;
  vec3 sun = normalize(vec3(cos(angle), sin(angle), .45));
  float diffuse = max(0., dot(n, sun));
  float inside = step(0., dot(n.xy, vec2(60.) - mid)) * (1. - n.z);
  float sky = .5 + .5 * n.z;
  float foot = exp(-pos.z * .32);
  vec3 plaster = mix(soft, bg, .24 + .41 * sky + .32 * diffuse - .18 * foot);
  plaster = mix(plaster, beam, aperture(pos) * lightOn * inside * diffuse * .90);
  vec3 dark = mix(surface, fg, .07 + .13 * sky + .13 * diffuse);
  dark = mix(dark, beam, inside * lightOn * (.16 + .28 * foot));
  color = mix(plaster, dark, night);
  if (n.z > .5) {
    vec2 top = abs(pos.xy - mid) - size;
    float lip = ink(-max(top.x, top.y) - .12, px);
    color = mix(mix(bg, beam, .26), mix(soft, beam, .26), night);
    color = mix(color, fg, .27 * lip);
  }
}

vec3 shade(vec2 uv) {
  float c = camera.x, s = camera.y, tilt = camera.z;
  float px = camera.w / resolution.y;
  vec3 right = vec3(c, s, 0.);
  vec3 down = vec3(-s * cos(tilt), c * cos(tilt), -sin(tilt));
  vec3 view = cross(right, down);
  vec2 screen = (vec2(uv.x, 1. - uv.y) - .5) * camera.w;
  vec3 ray = vec3(60., 60., 7. * engage) + screen.x * right + screen.y * down;
  vec2 p = ray.xy - ray.z * view.xy / view.z;

  vec3 paper = bg;
  float w = mix(.17, 1.43, solid);
  float depth = -1., contact = 100.;
  vec3 block = paper;
  wall(p, view, vec2(60.,18.), vec2(42.+w,w), walls.x, px, depth, block, contact);
  wall(p, view, vec2(102.,50.), vec2(w,32.+w), walls.y, px, depth, block, contact);
  wall(p, view, vec2(60.,102.), vec2(42.+w,w), walls.z, px, depth, block, contact);
  wall(p, view, vec2(18.,60.), vec2(w,42.+w), walls.w, px, depth, block, contact);

  vec2 box = abs(p - 60.) - 42.;
  bool interior = max(box.x, box.y) < 0.;
  if (interior) {
    vec3 floorColor = mix(surface, soft, .19 + .08 * lightOn);
    float sun = aperture(vec3(p, 0.)) * lightOn;
    float lamp = exp(-length(p - vec2(76., 76.)) * .023);
    vec3 day = mix(floorColor, beam, sun * (.65 + .35 * p.x / 102.));
    vec3 dark = mix(surface, beam, lightOn * (.12 + .41 * lamp));
    paper = mix(bg, mix(day, dark, night), engage);
  } else if (p.x >= 102.) {
    float spill = aperture(vec3(p, 0.)) * exp(-(p.x - 102.) * .064);
    paper = mix(paper, beam, spill * night * lightOn * solid * .67);
  }
  // 墙脚半影与球的接触影。
  float shadeWall = .18 * exp(-contact * .94) + .10 * exp(-contact * .19);
  paper *= 1. - shadeWall * solid;
  vec2 foot = p - person;
  vec2 castOffset = foot + vec2(2.4, .8);
  paper *= 1. - solid * (.15 * exp(-dot(foot,foot) * .09) + .11 * exp(-dot(castOffset,castOffset) * .048));

  float pathInk = ink(route(p) - .20, px);
  paper = mix(paper, fg, pathInk * (1. - .54 * solid));
  vec2 courtyard = p - vec2(77.,64.);
  float radius = length(courtyard);
  float lift = ring * solid;
  float pool = 1. - smoothstep(0., 14.5, radius);
  paper = mix(paper, beam, lift * (.47 * pool + .12 * step(radius, 14.5)));
  vec2 rim = courtyard + view.xy / view.z * lift * 1.18;
  float turn = fract(atan(rim.x, -rim.y) / 6.2831853 + 1.);
  float outer = ink(abs(length(rim) - 14.5) - .20 - lift * .36, px);
  float base = ink(abs(radius - 14.5) - .20 - lift * .46, px);
  if (turn <= ring && ring > 0.) {
    paper = mix(paper, soft, base * .63 * lift);
    paper = mix(paper, mix(fg, mix(bg, beam, .36), .91 * lift), outer);
  }

  if (depth >= 0.) paper = mix(paper, block, smoothstep(.0, .24, solid));
  // 收平时用 SVG 的方端线宽直接求覆盖率，避免斜视求交在零高度处退化。
  if (solid < .24) {
    float edge = min(abs(box.y), abs(p.x - 18.));
    if (p.y <= 82. + w) edge = min(edge, abs(p.x - 102.));
    float line = max(edge - w, max(box.x, box.y) - w);
    paper = mix(paper, fg, ink(line, px) * (1. - smoothstep(.0, .24, solid)));
  }

  vec3 center = vec3(person, 3.2);
  vec3 v = vec3(p, 0.) - center;
  vec3 d = v - view * dot(view,v);
  float ball = ink(length(d) - 3.2, px);
  if (ball > 0.) {
    vec3 n = (d + view * sqrt(max(0., 10.24 - dot(d,d)))) / 3.2;
    float key = max(0., dot(n, normalize(vec3(.72, -.45, .62))));
    vec3 wood = dotColor * (.53 + .28 * n.z + .37 * key) + .09 * beam * key;
    paper = mix(paper, mix(dotColor, wood, solid), ball);
  }
  // 漏到屋外的灯光和纸面的投影在画布边界前衰减到零。
  vec2 margin = min(uv, 1. - uv);
  return mix(bg, paper, smoothstep(0., .06, min(margin.x, margin.y)));
}
`;

const smooth = (p: number, a: number, b: number) => {
  const t = Math.max(0, Math.min(1, (p - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function mount(root: HTMLElement, path: SVGPathElement, state: StoryFrame,
  connect: (notify?: () => void) => void) {
  const host = root.querySelector<HTMLElement>('[data-model]')!;
  const canvas = host.querySelector('canvas')!;
  const art = host.parentElement!;
  const dim = host.querySelector('.dim')!;
  stage(canvas, [host], (gl, wake, signal) => {
    const scene = program(gl, house);
    const { uniform } = scene;
    const walls = uniform('walls'), camera = uniform('camera'), person = uniform('person');
    const trail = uniform('trail'), ring = uniform('ring'), light = uniform('lightOn'), solid = uniform('solid');
    const length = path.getTotalLength();
    const points = Array.from({ length: 81 }, (_, i) => {
      const p = path.getPointAtLength(i / 80 * length);
      return [p.x, p.y];
    });
    let x = 0, y = 0, targetX = 0, targetY = 0, start: number | undefined;
    if (!touch) {
      art.addEventListener('pointermove', e => {
        const r = art.getBoundingClientRect();
        targetX = clamp(2 * (e.clientX - r.left) / r.width - 1);
        targetY = clamp(2 * (e.clientY - r.top) / r.height - 1);
        wake();
      }, { signal });
      art.addEventListener('pointerleave', () => { targetX = targetY = 0; wake(); }, { signal });
    }
    connect(() => wake());
    return [{
      draw(time, colors, steps) {
        const { p } = state;
        x = approach(x, targetX, steps);
        y = approach(y, targetY, steps);
        const volume = 1 - smooth(p, .86, .94);
        const rise = smooth(p, .10, .32) * volume;
        const yaw = (12 + x * 5) * rise * Math.PI / 180;
        const tilt = (29 + y * 5) * rise * Math.PI / 180;
        const c = Math.cos(yaw), s = Math.sin(yaw), ct = Math.cos(tilt);
        const span = 104 + 17 * rise;
        scene.use(colors, x, y, rise);
        if (start === undefined) {
          gl.uniform2fv(uniform('path[0]'), points.flat());
          start = time;
        }
        gl.uniform4f(camera, c, s, tilt, span);
        gl.uniform4fv(walls, state.walls);
        gl.uniform2f(person, state.x, state.y);
        gl.uniform1f(solid, volume);
        gl.uniform1f(light, state.light);
        gl.uniform1f(trail, state.trail);
        gl.uniform1f(ring, state.ring);
        scene.draw();

        // 尺寸线仍是 SVG，用同一正交投影贴合右墙的基线。
        dim.setAttribute('transform', `translate(60 60) scale(${104 / span}) translate(0 ${7 * rise * Math.sin(tilt)}) matrix(${c} ${-s * ct} ${s} ${c * ct} 0 0) translate(-60 -60)`);
        const fade = smooth(time - start, 0, 600);
        host.style.setProperty('--model-o', String(fade * (1 - smooth(p, .945, .988))));
        host.classList.toggle('flat', p >= .94);
        host.classList.toggle('complete', p >= .988);
        host.classList.add('ready');
        return fade < 1 || x !== targetX || y !== targetY;
      },
    }];
  }, () => {
    connect();
    host.classList.remove('ready', 'flat', 'complete');
    dim.removeAttribute('transform');
  });
}
