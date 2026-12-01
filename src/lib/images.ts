// 读取 tools/build_images.py 生成的清单。构建期若引用了不存在的图片，直接报错，避免上线后出现空洞。
import manifest from '../data/images.json';
import { u } from './url';

export interface Img {
  id: string;
  room: string;
  floor?: string;
  alt: string;
  width: number;
  height: number;
  color: string;
  lqip: string;
  src: string;
  srcset: { w: number; src: string }[];
}

type Manifest = Record<string, { images: Img[]; drawings: Img[] }>;
const m = manifest as unknown as Manifest;

export function img(slug: string, id: string): Img {
  const found = m[slug]?.images.find((i) => i.id === id);
  if (!found) throw new Error(`[images] 清单里找不到 ${slug}/${id}，请先运行 npm run images`);
  return found;
}

export function drawings(slug: string): Img[] {
  return m[slug]?.drawings ?? [];
}

export const srcsetOf = (i: Img) => i.srcset.map((s) => `${u(s.src)} ${s.w}w`).join(', ');
export const largest = (i: Img) => u(i.srcset[i.srcset.length - 1].src);
