# SoDesign 个人网站

住宅室内设计师的作品集网站。Astro 静态站点，构建产物是纯 HTML/CSS/少量 JS，字体全部自托管（不依赖 Google Fonts），可直接部署到任何静态托管或国内 OSS/COS。

## 常用命令

```sh
npm install          # 安装依赖
npm run dev          # 本地开发 http://localhost:4321
npm run build        # 构建到 dist/（正式发布：SITE_URL=https://你的域名 npm run build）
npm run images       # 从原始素材重新生成网站图片（见下）
```

## 补齐占位信息

页面上带虚线下划线、用〔〕括起来的文字都是占位。

| 要改什么 | 文件 |
|---|---|
| 设计师姓名、简介、照片、联系方式、ICP 备案号 | `src/data/site.ts` |
| 各案例的地点、面积、年份、阶段、文字 | `src/data/projects.ts` |
| 关于页服务第 04 项 | `src/pages/about.astro` |
| 首页「素」的六幕文案、「三件事」 | `src/components/BrandStory.astro`、`src/pages/index.astro` |
| 联系页的「首次沟通 / 回复时间 / 接单范围」 | `src/pages/contact.astro` |

照片与二维码放到 `public/img/about/`，再在 `site.ts` 里填路径。字段改成空字符串 `''` 时该行自动隐藏。

## 首页

首页开头不放作品图：随滚动把 Logo 拆成「人、屋、口、路、空、素」六幕画出来，照进开口的光按访客当地时间变化；下面是「光 / 材 / 间」和作品目录。作品目录里每套房子一条竖条带：一条对应一张效果图，先是这张图的平均色，从深到浅排开，滚到这里时一条条换成图；电脑上鼠标移上去会展开，手机上滚到屏幕中间会自动轮流展开。昼 / 夜按当地时间自动切换（19:00–6:00 为夜），右上角可手动切换并记住。「So，是素」是提案中的品牌诠释（广州话「素」与 So 近音），页面上刻意不解释，需设计师确认。首页小字尽量不写，只在「口」「空」「素」三幕各留一句。

## 图片

原始效果图与施工图（`设计案例/`，约 1GB）不进版本库。`tools/images.config.json` 决定选用哪些图、归到哪个空间、施工图取哪一页以及如何旋转裁切；`npm run images` 生成多尺寸 WebP 到 `public/img/` 并写出清单 `src/data/images.json`。生成物已提交，部署时不需要原始素材。

原始 zip / PDF 的文件名含小区名，配置里只写别名（如 `tongyan-renders.zip`），别名到真实路径的对应写在 `tools/sources.local.json`（不进版本库，换电脑时需重新创建）。

新增案例：在 `images.config.json` 加一个项目 → 运行 `npm run images` → 在 `src/data/projects.ts` 写文字与编排。

> 施工图截取时必须裁掉图签（含小区名、房号）。已有的两份图签均已裁除。

## 预览

首次使用需在仓库 Settings → Pages 把发布来源设为 GitHub Actions。之后推送到 `main` 后，`.github/workflows/pages.yml` 自动发布到 GitHub Pages（子路径 `/仓库名/`，带 noindex 不被搜索引擎收录）。本地模拟：`SITE_URL=https://xxx.github.io BASE_PATH=/sodesign NOINDEX=1 npm run build`。

## 上线前

- 用 `SITE_URL=https://你的域名 npm run build` 构建，否则页面不带 canonical 和微信分享封面图。
- 面向大陆访问：用已备案域名部署到国内对象存储 + CDN，并在 `site.ts` 填写 ICP 备案号；未备案可先用香港节点。
- 确认三位业主同意公开展示效果图；页面已不出现小区名与房号。
