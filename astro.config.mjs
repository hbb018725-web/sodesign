import { defineConfig } from 'astro/config';

// 正式域名在构建时提供：SITE_URL=https://你的域名 npm run build
// 未提供时不输出 canonical 与 og:image，避免把错误地址发布出去。
export default defineConfig({
  site: process.env.SITE_URL || undefined,
  trailingSlash: 'ignore',
  build: { format: 'directory' },
  devToolbar: { enabled: false },
});
