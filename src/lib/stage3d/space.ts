// 保留原格栅最大的空隙，两侧各取一组累计间距，作为片墙的横坐标。
export function space(bars: number[]): string {
  const stops = [0];
  for (const gap of bars) stops.push(stops[stops.length - 1] + gap);
  const split = bars.indexOf(Math.max(...bars));
  const sample = (a: number, b: number, count: number, start: number) =>
    Array.from({ length: count }, (_, i) => {
      const station = stops[Math.round(a + i * (b - a) / (count - 1))];
      return (start + (station - stops[a]) / (stops[b] - stops[a])).toFixed(4);
    });
  const xs = [...sample(0, split, 5, -1.56), ...sample(split + 1, bars.length, 4, .56)];

  return `
    // x 轴向右，y 轴向上，z 轴指向远墙。每片墙依次给出中线、前沿、后沿、高。
    const vec4 fins[9] = vec4[9](
      vec4(${xs[0]}, -1.85,  0.90, 3.32),
      vec4(${xs[1]}, -1.12,  1.30, 3.08),
      vec4(${xs[2]}, -0.16,  2.52, 3.20),
      vec4(${xs[3]},  0.86,  3.86, 2.83),
      vec4(${xs[4]},  2.28,  4.60, 2.92),
      vec4(${xs[5]},  2.56,  4.91, 2.80),
      vec4(${xs[6]},  1.39,  3.91, 3.04),
      vec4(${xs[7]}, -0.23,  2.17, 2.96),
      vec4(${xs[8]}, -1.37,  1.13, 3.22)
    );
    const float rear = 5.0, height = 2.66, door = 2.08, width = .53, halfWall = .023;
    const vec3 person = vec3(.47, .080, -.58);

    vec4 panel(int i) {
      vec4 w = fins[i];
      w.x += sign(w.x) * engage * (.24 - .10 * abs(w.x));
      return w;
    }

    // 射线与长方体的三组平行面相交，同时求出最近表面和法线。
    void intersect(vec3 eye, vec3 inv, vec3 lo, vec3 hi, inout float dist, inout vec3 n) {
      vec3 a = (lo - eye) * inv, b = (hi - eye) * inv;
      vec3 entry = min(a,b), farT = max(a,b);
      float t = max(max(entry.x, entry.y), entry.z);
      if (t < dist && t <= min(min(farT.x, farT.y), farT.z)) {
        dist = t;
        n = -sign(inv) * step(vec3(t), entry);
      }
    }

    vec3 shade(vec2 uv) {
      // 27° 长焦，绕空地中心沿水平方向探看，竖向构图不随手势改变。
      float yaw = radians(8.0) * motion.x;
      vec3 right = vec3(cos(yaw), 0., sin(yaw));
      vec3 forward = normalize(vec3(-sin(yaw), -.204, cos(yaw)));
      vec3 eye = vec3(0., 1.14, 1.55) - forward * (12.45 - .75 * engage);
      vec2 q = (uv - .5) * vec2(.8, 1.) * (2. * tan(radians(13.5)));
      vec3 ray = normalize(forward + q.x * right + q.y * cross(forward, right));
      vec3 inv = 1. / mix(ray, vec3(.000001), lessThan(abs(ray), vec3(.000001)));
      vec3 sun = vec3(.17, .495, 1.);
      vec3 key = normalize(sun);
      // 木球按像素覆盖率与背后混合，轮廓不出锯齿；fwidth 要在分支前求。
      vec3 rel = person - eye;
      float t = dot(ray, rel);
      vec3 offset = ray * t - rel;
      float miss = length(offset);
      float cover = clamp((person.y - miss) / max(fwidth(miss), 1e-5) + .5, 0., 1.);
      float hit = max(0., person.y * person.y - miss * miss);
      vec3 normal = (offset - ray * sqrt(hit)) / person.y;
      vec3 ball = dotColor * (.79 + .24 * normal.y + .35 * max(0., dot(normal, key)));
      float dist = ray.y < 0. ? -eye.y * inv.y : 1000.;
      vec3 n = vec3(0., 1., 0.);
      for (int i = 0; i < 9; ++i) {
        vec4 w = panel(i);
        intersect(eye, inv, vec3(w.x - halfWall, 0., w.y), vec3(w.x + halfWall, w.w, w.z), dist, n);
      }
      intersect(eye, inv, vec3(-5., 0., rear), vec3(-width, height, rear+.13), dist, n);
      intersect(eye, inv, vec3(width, 0., rear), vec3(5., height, rear+.13), dist, n);
      intersect(eye, inv, vec3(-width, door, rear), vec3(width, height, rear+.13), dist, n);
      vec3 p = eye + ray * dist;
      if (p.z > rear + .13) {
        float y = eye.y + ray.y * (rear - eye.z) * inv.z;
        return mix(y > height ? surface : mix(beam, surface, .06 + .08 * night + .045 * y + .036 * y * y), ball, cover);
      }

      if (t - sqrt(hit) >= dist) cover = 0.;
      if (cover >= 1.) return ball;

      // 把受光点投回门洞和每道片墙，半影随遮挡物与受光面的距离扩散。
      float depth = max(0., rear - p.z);
      vec2 cut = p.xy + depth * sun.xy;
      float pen = .012 + .035 * depth;
      float through = 1. - smoothstep(-pen, pen, max(abs(cut.x) - width, cut.y - door));
      float light = max(through, (1. - night) * smoothstep(-pen, pen, cut.y - height));
      float nearWall = depth * (1. - through) + through;
      for (int i = 0; i < 9; ++i) {
        vec4 w = panel(i);
        float dx = w.x - p.x;
        float dz = max(w.y - p.z, p.z - w.z);
        nearWall = min(nearWall, length(max(vec2(abs(dx) - halfWall, dz), 0.)));
        if (dx > 0.) {
          float travel = dx / sun.x;
          vec2 yz = p.yz + sun.yz * travel;
          float halfSpan = halfWall / sun.x;
          float edge = max(yz.x - w.w - halfSpan * sun.y, max(w.y - yz.y, yz.y - w.z) - halfSpan);
          float blur = .012 + .05 * travel;
          light = min(light, smoothstep(-blur, blur, edge));
        }
      }
      float hemi = .08 * n.x + .118 * n.y + .056 * (p.y - 1.3) * (1. - n.y);
      vec3 clay = mix(surface, fg, mix(.205 - hemi + .06 * abs(n.z), .116 + hemi * .66 + .093 * abs(n.z), night));
      vec3 toDoor = vec3(0., .90, rear) - p;
      float bounce = max(0., dot(n, normalize(toDoor))) * exp(-.34 * length(toDoor));
      clay = mix(clay, beam, (.12 + night * .48) * bounce);
      float diffuse = min(1., 2.1 * max(0., dot(n, key))) * light;
      clay = mix(clay, mix(bg, beam, .50 + .50 * night), diffuse * (1. - .47 * night));
      // 墙脚与木球的接触阴影。远层渐退到画框底色。
      float contact = exp(-nearWall * 12. - p.y * 4.);
      vec3 delta = p - person;
      float shadow = length(delta - key * dot(delta, key));
      float under = dot(delta, key) < 0. ? 1. - smoothstep(.045, .141, shadow) : 0.;
      clay *= 1. - .21 * contact - .19 * under - .68 * exp(-length(delta.xz) * 21. - p.y * 8.);
      return mix(mix(clay, surface, .51 * smoothstep(-2., 5.6, p.z)), ball, cover);
    }
  `;
}
