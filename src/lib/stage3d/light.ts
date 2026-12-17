// 用同一组实体尺寸计算正交投影和格栅的遮光范围。坐标中 Y 向上，Z 朝室外。
export const light = /* glsl */ `
const vec2 fin = vec2(.030, .023); // 格栅截面半宽 (X, Z)
const float pitch = .22;
const float screenX = .97;
const float sill = .28;
const float lintel = 1.94;
const float backZ = -.69;
const float capZ = -.54;
const float sideX = -.925;

// 由接收面上的一点反投到窗面。穿过同一根格栅的光线会在三面自然接续。
float sunlight(vec3 p, vec2 slope, float pixel) {
  float reach = max(screenX - p.x, 0.);
  vec2 windowPoint = p.yz + reach * slope;
  float blur = pixel + .019 * reach;
  vec2 aperture = min(windowPoint - vec2(sill, -.66),
                      vec2(lintel, .66) - windowPoint);
  float clear = smoothstep(-blur, blur, min(aperture.x, aperture.y));
  float gap = abs(mod(windowPoint.y, pitch) - .5 * pitch);
  float radius = fin.y + fin.x * slope.y;
  return clear * smoothstep(radius - blur, radius + blur, gap);
}

const int floorPanel = 0, leftPanel = 1, backPanel = 2, frame = 3;

vec3 plaster(vec3 p, vec3 n, int part, vec2 slope, float pixel, float lipY) {
  bool inside = (part == floorPanel && n.y > .5)
             || (part == leftPanel && n.x > .5)
             || (part == backPanel && n.z > .5);
  float height = clamp(.5 * p.y, 0., 1.);
  vec3 sun = normalize(vec3(1., slope));
  float lambert = max(0., dot(n, sun));
  float dusk = smoothstep(.12, 1., motion.x);
  vec3 warm = mix(beam, dotColor, .12 * dusk);
  vec3 day = mix(bg, soft, .48 - .12 * n.y - .08 * height);
  vec3 dark = mix(bg, soft, .14 + .10 * n.y + .08 * height);
  float occlusion = 0.;

  if (inside) {
    float fromBack = max(0., p.z - backZ);
    float fromSide = max(0., p.x - sideX);
    float fromFloor = max(0., p.y);
    float corner = min(part == leftPanel ? fromFloor : fromSide,
                       part == backPanel ? fromFloor : fromBack);
    float edge = max(0., .9 - p.x);
    occlusion = .15 * exp(-corner * 22.) + .13 * exp(-corner * 5.)
              + .12 * exp(-edge * 14.);
    float lit = sunlight(p, slope, pixel);
    day = mix(day, warm, lit * (.48 + .58 * lambert));

    // 梁下光源藏在挑出的梁唇后，光沿背墙向下衰减，在转角处留下少量反射。
    float drop = max(lipY - p.y, 0.);
    float wash = exp(-drop * 1.95 - fromBack * 4.8);
    if (part == backPanel) {
      float width = smoothstep(0., .15, min(edge, fromSide));
      wash *= .64 + .25 * width;
      wash += .19 * exp(-drop * 26.) * width;
    } else {
      wash *= .48;
    }
    dark = mix(dark, beam, min(1., wash + .07 * exp(-fromBack * 1.8)));
  } else {
    // 露出的纸板断面与格栅。前侧背光，侧面和顶面朝向太阳。
    day = mix(day, warm, .13 + .80 * lambert + .18 * n.y);
    dark += (soft - bg) * (.15 * n.y + .08 * n.x + .11 * exp(-abs(p.z - backZ) * 3.));
    if (part == frame && p.x > .9) {
      occlusion = .15 * exp(-min(abs(p.y - lintel), abs(p.y - sill)) * 22.);
    }
  }
  return mix(mix(day, fg, occlusion), mix(dark, bg, occlusion), night);
}

// 视点始终在三个正半轴一侧。沿射线求长方体的出入点，
// 以两点间距计算轮廓覆盖率，避免细格栅边缘在小屏上出现锯齿。
void panel(inout vec3 color, vec3 origin, vec3 eye, vec3 lo, vec3 hi,
           int part, vec2 slope, float pixel, float lipY) {
  vec3 nearFace = (hi - origin) / eye;
  vec3 farFace = (lo - origin) / eye;
  float t = min(nearFace.x, min(nearFace.y, nearFace.z));
  float span = t - max(farFace.x, max(farFace.y, farFace.z));
  float aa = 1.7 * pixel;
  if (span < -aa) return;
  vec3 n = t == nearFace.x ? vec3(1,0,0) :
           t == nearFace.y ? vec3(0,1,0) : vec3(0,0,1);
  vec3 paper = plaster(origin + eye * t, n, part, slope, pixel, lipY);
  color = mix(color, paper, smoothstep(-aa, aa, span));
}

vec3 shade(vec2 uv) {
  // 正交视图，视宽恒定。时角在正午两侧各偏十五度。
  vec3 eye = normalize(vec3(.465, .426, .776));
  vec3 right = normalize(vec3(eye.z, 0., -eye.x));
  vec3 up = cross(eye, right);
  float pixel = 3.1 / resolution.x;
  vec2 xy = (uv - .5) * vec2(3.1, 3.875);
  vec3 ray = vec3(0., .99, 0.) + right * xy.x + up * xy.y;
  vec2 slope = vec2(.72 - .14 * motion.x * motion.x, tan(.40 + .262 * motion.x));
  float lipY = lintel - (capZ - backZ) * eye.y / eye.z;

  // 在模型底面所在的纸面上评估接触影，远离边缘即还原画框底色。
  vec2 desk = ray.xz - (ray.y + .08) * eye.xz / eye.y;
  float distanceToBase = length(max(abs(desk) - vec2(1., .76), 0.));
  float shadow = .20 * exp(-distanceToBase * 24.) + .09 * exp(-distanceToBase * 6.);
  vec3 c = mix(surface, mix(fg, bg, night), shadow);

  // 固定视向下，由远及近绘制底板、两面墙、挑梁和窗框。
  panel(c, ray, eye, vec3(-1,-.08,-.76), vec3(1,0,.76), floorPanel, slope, pixel, lipY);
  panel(c, ray, eye, vec3(-1,0,-.76), vec3(sideX,2.06,.76), leftPanel, slope, pixel, lipY);
  panel(c, ray, eye, vec3(sideX,0,-.76), vec3(1,2.06,backZ), backPanel, slope, pixel, lipY);
  // 梁顶和窗台断面各用一整块，避免两块共面的抗锯齿边缘漏出底色。
  panel(c, ray, eye, vec3(sideX,lintel,-.76), vec3(1,2.06,capZ), frame, slope, pixel, lipY);
  panel(c, ray, eye, vec3(.90,-.08,backZ), vec3(1,sill,.685), frame, slope, pixel, lipY);
  for (int i = 0; i < 6; ++i) {
    float z = (float(i) - 2.5) * pitch;
    panel(c, ray, eye, vec3(screenX - fin.x, sill, z - fin.y),
          vec3(screenX + fin.x, lintel, z + fin.y), frame, slope, pixel, lipY);
  }
  panel(c, ray, eye, vec3(.90,lintel,-.76), vec3(1,2.06,.685), frame, slope, pixel, lipY);
  return c;
}
`;
