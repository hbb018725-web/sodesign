// 正交相机，模型单位是毫米。两块样板共面，分别止于 x=32 和始于 x=34。
export const material = `
float hash(vec2 p) {
  vec3 q = fract(p.xyx * vec3(.1031, .1030, .0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

// 连同两个偏导一起求值，导管和微孔的明暗随掠射光方向翻转。
vec3 noiseSlope(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 t = f * f * (3. - 2. * f);
  float a = hash(i), b = hash(i + vec2(1., 0.));
  float c = hash(i + vec2(0., 1.)), d = hash(i + 1.);
  vec2 k = vec2(b, c) - a;
  float m = a - b - c + d;
  return vec3(a + dot(k, t) + m * t.x * t.y, 6. * f * (1. - f) * (k + m * t.yx));
}

vec3 oak(vec2 p, float detail, out vec2 slope) {
  vec2 knot = (p - vec2(-55., 38.)) * vec2(1., .52);
  float r = length(knot);
  float drift = noiseSlope(p * vec2(.037, .012)).x;
  float u = p.x + 3.6 * drift + .7 * noiseSlope(p * vec2(.12, .034)).x;
  u -= knot.x * exp(-r*r / 212.);
  float ring = 1.23 * u + 4. * noiseSlope(vec2(.051 * u, p.y * .006)).x;
  float late = .5 + .5 * cos(ring);
  float core = 1. - smoothstep(2., 8., r + drift);
  vec3 vessel = noiseSlope(vec2(u * .98, p.y * .17));
  float pore = smoothstep(.55, .89, vessel.x) * (.3 + .7 * late);
  float fibre = noiseSlope(vec2(u * 2.6, p.y * .052)).x - .5;
  slope = vec2(-.072 * sin(ring) * late, 0.) -
          vessel.yz * vec2(.25, .035) * pore * detail;
  float tone = .26 + .29 * noiseSlope(vec2(.13 * u, p.y * .009)).x;
  tone -= .14 * late * late + (.21 * pore + .18 * fibre) * detail;
  tone -= core * (.24 + .1 * cos(3.6 * r + 5. * drift));
  vec3 heart = mix(dotColor, beam * .47, night);
  heart += .46 * (heart - heart.g);
  return mix(heart, mix(bg, fg, night), clamp(tone, 0., .75));
}

vec3 stone(vec2 p, float detail, out vec2 slope) {
  vec3 grain = noiseSlope(p * 1.16);
  float pit = smoothstep(.74, .97, grain.x);
  slope = -grain.yz * (.034 + .23 * pit) * detail;
  float cloud = noiseSlope(p * .053).x + .5 * noiseSlope(p * .28).x - .75;
  vec3 mineral = mix(lineColor, soft, .19 + .27 * night);
  mineral = mix(mineral, vec3(mineral.g), .56);
  return mineral * (1. + .094 * cloud + (.08 * (grain.x - .5) - .25 * pit) * detail);
}

// 先求包围盒交点。平面一次命中，只有进入圆角的射线才需要继续求交。
void slab(vec3 ray, vec3 eye, float left, float right, inout float nearest, inout vec3 normal) {
  vec3 q = ray - vec3(.5 * (left + right), 0., 0.);
  vec3 halfSize = vec3(.5 * (right - left), 163., 12.);
  vec3 a = (q - halfSize) / eye, b = (q + halfSize) / eye;
  vec3 lo = min(a, b), hi = max(a, b);
  float t = max(max(lo.x, lo.y), lo.z);
  float end = min(min(hi.x, hi.y), min(hi.z, nearest));
  const float radius = 2.2;
  for (int i = 0; i < 6; ++i) {
    if (t > end) break;
    vec3 p = q - t * eye;
    vec3 v = max(abs(p) - halfSize + radius, 0.);
    float h = length(v);
    vec3 n = sign(p) * v / max(.001, h);
    if (h < radius + .01) {
      nearest = t;
      normal = n;
      return;
    }
    t += (h - radius) / max(.08, dot(n, eye));
  }
}

float edgeDistance(vec2 p) {
  return length(max(abs(p) - vec2(112., 161.), 0.)) - 2.;
}

vec3 shade(vec2 uv) {
  vec2 screen = (uv - .5) * vec2(360., 450.);
  screen = mat2(.97437, .22495, -.22495, .97437) * screen;
  vec3 eye = normalize(vec3(.33 + .105 * motion.x, -.42 + .105 * motion.y, 1.));
  vec3 right = normalize(cross(vec3(0., 1., 0.), eye));
  vec3 ray = right * screen.x + cross(eye, right) * screen.y;
  float angle = -.55 + 1.35 * motion.x;
  vec3 light = normalize(vec3(sin(angle), cos(angle), .31 + .08 * motion.y));
  float nearest = 1e4;
  vec3 n = vec3(0.);
  slab(ray, eye, -114., 32., nearest, n);
  slab(ray, eye, 34., 114., nearest, n);
  if (nearest == 1e4) {
    vec2 floorPoint = ray.xy - eye.xy * (ray.z + 12.) / eye.z;
    float contact = exp(-.24 * max(0., edgeDistance(floorPoint)));
    float shadow = 1. - smoothstep(-2., 23., edgeDistance(floorPoint + 14. * light.xy));
    vec2 margin = min(uv, 1. - uv);
    return surface * (1. - (.22 * contact + .14 * shadow) * smoothstep(0., .07, min(margin.x, margin.y)));
  }

  vec3 p = ray - nearest * eye;
  // 侧面顺着圆角延续纹理，端面沿厚度方向切开年轮。
  vec2 local = p.xy + (12. - p.z) * n.xy;
  float detail = mix(.46, 1., smoothstep(250., 610., resolution.x));
  vec2 slope;
  vec3 albedo;
  if (p.x < 33.) albedo = oak(local, detail, slope);
  else albedo = stone(local, detail, slope);
  vec3 N = normalize(n - vec3(slope * n.z, 0.));
  float seam = 1. - smoothstep(1., 3.8, abs(p.x - 33.));
  float occlusion = 1. - seam * (.18 + .67 * smoothstep(0., 3., 12. - p.z));
  float sweep = (p.x + .17 * p.y - 126. * motion.x) / 74.;
  float direct = max(0., dot(N, light)) * (.61 + .42 * engage * exp(-sweep * sweep));
  float ambient = .6 + .19 * N.z + .06 * N.y;
  return albedo * occlusion * (ambient + direct * beam) * (1. - .3 * night);
}
`;
