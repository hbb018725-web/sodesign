# 作品集图片预处理

在仓库根目录用系统 Python 3.9+ 运行。需要支持 WebP 的 Pillow。处理施工图另需 macOS 上带 PDFKit 的 Swift。

```sh
python3 tools/build_images.py --src /path/to/originals
python3 tools/build_images.py --src /path/to/originals --only heguang --force --jobs 2
```

- `--src` 指向原始素材目录。配置中的素材路径均相对于此目录。
- `--config` 默认读取 `tools/images.config.json`。`--public` 默认写入 `public`，`--manifest` 默认写入 `src/data/images.json`。
- `--only` 仅处理所选项目，并保留清单中其他项目的内容。`--force` 重建本次选中的全部图片。`--jobs` 默认使用一半逻辑 CPU，至少为 1。

## 清单配置

- `widths` 是 WebP 的目标宽度（像素）。跳过大于原宽的档位。若全部跳过，则输出原宽一档。`quality` 是效果图的 WebP 质量，施工图固定为 85。
- `projects` 的键是项目 `slug`，每个项目有 `images` 和 `drawings` 两个数组。同一项目中的 `id` 必须唯一，并用作输出文件名的一部分。
- `images` 条目填写 `id`、`room`，以及 `file` 或一组 `zip`、`member`。`member` 填解码后的完整成员名（包含包内目录）。可填写 `floor` 和 `alt`，省略 `alt` 时用 `room`。
- `drawings` 条目填写 `id`、`pdf`、`page`（从 1 开始）和 `room`。可用 `rotate` 指定顺时针旋转 `0`、`90`、`180` 或 `270` 度，再用 `crop: [x0, y0, x1, y1]` 从旋转后的图像左上角按 `0–1` 的比例裁剪。

效果图输出到 `public/img/<slug>/`，施工图输出到对应的 `drawings/`。清单记录原始尺寸（施工图为旋转、裁剪后的尺寸）、平均色、24px WebP 预览及各档网站路径。增量构建通过 `tools/.image-cache.json` 复用结果，并清理缓存记录中已不再使用的 WebP。

```sh
python3 -m unittest discover -s tools/tests
```
