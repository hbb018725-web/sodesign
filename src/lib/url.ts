// 站点可能部署在子路径下（如 GitHub Pages 的 /sodesign/）。所有站内绝对路径都经过 u() 加前缀。
const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');
export const u = (p: string) => (p && p.startsWith('/') ? BASE + p : p);
