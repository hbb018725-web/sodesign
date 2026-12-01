#!/usr/bin/env python3
import argparse
import base64
from concurrent.futures import ProcessPoolExecutor, as_completed
from contextlib import ExitStack
from dataclasses import dataclass
import hashlib
from io import BytesIO
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
from time import perf_counter
from typing import Optional
from zipfile import BadZipFile, ZipFile, ZipInfo

from PIL import Image, ImageStat


VERSION = 1
TOOLS = Path(__file__).resolve().parent
KINDS = ("images", "drawings")
# 可选的本地别名表（不进版本库）：配置里写别名，真实文件名（可能含小区名、房号）只留在本机
ALIASES_FILE = TOOLS / "sources.local.json"
ALIASES = json.loads(ALIASES_FILE.read_text(encoding="utf-8")) if ALIASES_FILE.exists() else {}
LANCZOS = getattr(Image, "Resampling", Image).LANCZOS
TRANSPOSE = getattr(Image, "Transpose", Image)
CLOCKWISE = {90: TRANSPOSE.ROTATE_270, 180: TRANSPOSE.ROTATE_180, 270: TRANSPOSE.ROTATE_90}


def output_dir(slug, kind):
    directory = Path("img") / slug
    return directory / "drawings" if kind == "drawings" else directory


def component(value):
    if not isinstance(value, str) or value in ("", ".", "..") or any(c in value for c in "/\\\0"):
        raise ValueError(f"无效的 slug 或 id：{value!r}")
    return value


@dataclass
class Job:
    slug: str
    kind: str
    entry: dict
    source: Path
    member: Optional[ZipInfo] = None
    fingerprint: str = ""

    @property
    def key(self):
        return f"{self.slug}/{self.entry['id']}"


def read_json(path, default=None):
    if default is not None and not path.exists():
        return default
    return json.loads(path.read_text(encoding="utf-8"))


def atomic_write(path, write):
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, prefix=".image-", delete=False) as output:
        temporary = Path(output.name)
        try:
            write(output)
            output.close()
            temporary.replace(path)
        finally:
            temporary.unlink(missing_ok=True)


def write_json(path, data):
    content = json.dumps(data, ensure_ascii=False, indent=1) + "\n"
    atomic_write(path, lambda output: output.write(content.encode("utf-8")))


def decoded_name(member):
    if member.flag_bits & 0x800:
        return member.filename
    try:
        return member.filename.encode("cp437").decode("gbk")
    except UnicodeError:
        return member.filename


def collect_jobs(projects, source_root):
    jobs = []
    keys = set()
    for slug, project in projects.items():
        component(slug)
        for kind in KINDS:
            for entry in project[kind]:
                component(entry["id"])
                if kind == "drawings":
                    filename = entry["pdf"]
                    page = entry["page"]
                    if type(page) is not int or page < 1 or entry.get("rotate", 0) not in (0, 90, 180, 270):
                        raise ValueError(f"{slug}/{entry['id']} 的 page 或 rotate 无效")
                    if "crop" in entry:
                        x0, y0, x1, y1 = entry["crop"]
                        if not (0 <= x0 < x1 <= 1 and 0 <= y0 < y1 <= 1):
                            raise ValueError(f"{slug}/{entry['id']} 的 crop 无效")
                elif "file" in entry and "zip" not in entry:
                    filename = entry["file"]
                elif "zip" in entry and "file" not in entry:
                    filename = entry["zip"]
                else:
                    raise ValueError(f"{slug}/{entry['id']} 必须指定 file 或 zip")
                filename = ALIASES.get(filename, filename)
                relative = Path(filename)
                source = (source_root / relative).resolve()
                if relative.is_absolute() or not source.is_relative_to(source_root):
                    raise ValueError(f"源路径必须位于 --src 下：{filename}")
                job = Job(slug, kind, entry, source)
                if job.key in keys:
                    raise ValueError(f"重复的 slug/id：{job.key}")
                keys.add(job.key)
                jobs.append(job)
    return jobs


def file_hash(stream):
    digest = hashlib.sha256()
    for block in iter(lambda: stream.read(1024 * 1024), b""):
        digest.update(block)
    return digest.hexdigest()


def fingerprint_sources(jobs, widths, quality):
    missing = []
    archives = {}
    hashes = {}
    with ExitStack() as stack:
        for job in jobs:
            if not job.source.is_file():
                missing.append(f"{job.key}  {job.source}")
                continue
            if job.kind != "images" or "zip" not in job.entry:
                continue
            if job.source not in archives:
                try:
                    archive = stack.enter_context(ZipFile(job.source))
                    archives[job.source] = archive, {
                        decoded_name(member): member for member in archive.infolist() if not member.is_dir()
                    }
                except (BadZipFile, OSError) as error:
                    archives[job.source] = None, str(error)
            archive, members = archives[job.source]
            name = job.entry["member"]
            if archive is None:
                missing.append(f"{job.key}  {job.source} :: {name}（无法读取 ZIP：{members}）")
            elif name not in members:
                missing.append(f"{job.key}  {job.source} :: {name}")
            else:
                job.member = members[name]
        if missing:
            raise ValueError("缺失或无法读取的素材：\n  " + "\n  ".join(missing))

        for job in jobs:
            source_key = job.source, job.member
            if source_key not in hashes:
                if job.member is None:
                    with job.source.open("rb") as stream:
                        hashes[source_key] = file_hash(stream)
                else:
                    archive, _ = archives[job.source]
                    with archive.open(job.member) as stream:
                        hashes[source_key] = file_hash(stream)
            payload = [hashes[source_key], job.entry, widths, quality, VERSION]
            job.fingerprint = hashlib.sha256(json.dumps(payload, sort_keys=True).encode("utf-8")).hexdigest()


def read_image(source):
    with Image.open(source) as image:
        has_alpha = "A" in image.getbands() or "transparency" in image.info
        return image.convert("RGBA" if has_alpha else "RGB")


def load_image(job, stage):
    if job.kind == "drawings":
        with tempfile.TemporaryDirectory(dir=stage) as folder:
            png = Path(folder) / "page.png"
            result = subprocess.run(
                ["swift", str(TOOLS / "render_pdf.swift"), str(job.source), str(job.entry["page"]), str(png), "3000"],
                capture_output=True, text=True,
            )
            if result.returncode:
                raise ValueError(result.stderr.strip() or f"Swift 退出状态 {result.returncode}")
            image = read_image(png)
        rotation = job.entry.get("rotate", 0)
        if rotation:
            image = image.transpose(CLOCKWISE[rotation])
        if "crop" in job.entry:
            pixels = tuple(round(coordinate * size) for coordinate, size in zip(job.entry["crop"], image.size * 2))
            if pixels[0] == pixels[2] or pixels[1] == pixels[3]:
                raise ValueError("crop 后的图像尺寸小于 1 像素")
            image = image.crop(pixels)
        return image
    if job.member is not None:
        with ZipFile(job.source) as archive, archive.open(job.member) as stream:
            return read_image(stream)
    return read_image(job.source)


def resized(image, width):
    if image.width == width:
        return image
    height = max(1, round(image.height * width / image.width))
    return image.resize((width, height), LANCZOS)


def encode_job(job, stage, widths, quality):
    start = perf_counter()
    try:
        image = load_image(job, stage)
        directory = output_dir(job.slug, job.kind)
        (stage / directory).mkdir(parents=True, exist_ok=True)
        quality = 85 if job.kind == "drawings" else quality
        srcset = []
        for width in [width for width in sorted(set(widths)) if width <= image.width] or [image.width]:
            relative = directory / f"{job.entry['id']}-{width}.webp"
            resized(image, width).save(stage / relative, "WEBP", quality=quality, method=6)
            srcset.append({"w": width, "src": "/" + relative.as_posix()})
        preview = BytesIO()
        resized(image, 24).save(preview, "WEBP", quality=quality, method=6)
        lqip = "data:image/webp;base64," + base64.b64encode(preview.getvalue()).decode("ascii")
        pixels = image
        if image.mode == "RGBA":
            pixels = Image.new("RGB", image.size, "white")
            pixels.paste(image, mask=image.getchannel("A"))
        color = "#" + "".join(f"{round(channel):02X}" for channel in ImageStat.Stat(pixels).mean)
        entry = {key: job.entry[key] for key in ("id", "room", "floor") if key in job.entry}
        entry.update(
            alt=job.entry.get("alt", job.entry["room"]), width=image.width, height=image.height,
            color=color, lqip=lqip, src=min(srcset, key=lambda item: abs(item["w"] - 1920))["src"], srcset=srcset,
        )
        return {"hash": job.fingerprint, "kind": job.kind, "entry": entry}, perf_counter() - start
    except (OSError, ValueError, RuntimeError, BadZipFile) as error:
        raise ValueError(f"{job.key}：{error}") from error


def record_paths(key, record):
    slug, image_id = key.split("/")
    directory = output_dir(component(slug), record["kind"])
    component(image_id)
    for item in record["entry"]["srcset"]:
        width = item["w"]
        if type(width) is not int or width < 1:
            raise ValueError(f"{key} 的缓存宽度无效")
        yield directory / f"{image_id}-{width}.webp"


def copy_output(source, destination):
    with source.open("rb") as stream:
        atomic_write(destination, lambda output: shutil.copyfileobj(stream, output))


def check_destination(path, source_root):
    if path.resolve().is_relative_to(source_root) or path.is_relative_to(source_root):
        raise ValueError(f"输出路径不能位于 --src 下：{path}")


def run(args):
    config_path = Path(args.config).resolve()
    config = read_json(config_path)
    widths, quality = config["widths"], config["quality"]
    if not widths or any(type(width) is not int or width < 1 for width in widths):
        raise ValueError("widths 必须是非空的正整数数组")
    if type(quality) is not int or not 0 <= quality <= 100:
        raise ValueError("quality 必须是 0–100 的整数")
    projects = config["projects"]
    if args.only is not None:
        if args.only not in projects:
            raise ValueError(f"未知项目：{args.only}")
        projects = {args.only: projects[args.only]}

    source_root = Path(args.src).resolve()
    public = Path(args.public).resolve()
    manifest_path = Path(args.manifest).resolve()
    cache_path = TOOLS / ".image-cache.json"
    jobs = collect_jobs(projects, source_root)
    fingerprint_sources(jobs, widths, quality)
    check_destination(manifest_path, source_root)
    check_destination(cache_path, source_root)
    if manifest_path in (config_path, cache_path.resolve()):
        raise ValueError("--manifest 不能覆盖配置或缓存文件")
    manifest = read_json(manifest_path, {}) if args.only is not None else {}
    cache = read_json(cache_path, {})
    root_key = str(public)
    previous = {
        key: roots[root_key] for key, roots in cache.items()
        if root_key in roots and (args.only is None or key.partition("/")[0] == args.only)
    }
    old_paths = {path for key, record in previous.items() for path in record_paths(key, record)}
    directories = {path.parent for path in old_paths} | {output_dir(job.slug, job.kind) for job in jobs}
    for relative in directories:
        directory = public / relative
        if directory.resolve() != directory:
            raise ValueError(f"输出目录不能经过符号链接：{directory}")
        check_destination(directory, source_root)

    records = {}
    pending = []
    for job in jobs:
        start = perf_counter()
        record = previous.get(job.key)
        if not args.force and record and record["hash"] == job.fingerprint and all(
            (public / path).is_file() and not (public / path).is_symlink() for path in record_paths(job.key, record)
        ):
            records[job.key] = record
            print(f"{job.key}  跳过  {perf_counter() - start:.2f}s", flush=True)
        else:
            pending.append(job)

    def completed(job, result):
        records[job.key], elapsed = result
        print(f"{job.key}  处理  {elapsed:.2f}s", flush=True)

    with tempfile.TemporaryDirectory(prefix=".image-stage-", dir=TOOLS) as folder:
        stage = Path(folder)
        if args.jobs > 1 and len(pending) > 1:
            with ProcessPoolExecutor(max_workers=min(args.jobs, len(pending))) as pool:
                futures = {pool.submit(encode_job, job, stage, widths, quality): job for job in pending}
                for future in as_completed(futures):
                    completed(futures[future], future.result())
        else:
            for job in pending:
                completed(job, encode_job(job, stage, widths, quality))

        paths = {path for key, record in records.items() for path in record_paths(key, record)}
        if any((public / path) == manifest_path for path in old_paths | paths):
            raise ValueError("--manifest 不能覆盖 WebP 输出文件")
        for job in pending:
            for path in record_paths(job.key, records[job.key]):
                copy_output(stage / path, public / path)

    for slug in projects:
        manifest[slug] = {kind: [] for kind in KINDS}
    for job in jobs:
        manifest[job.slug][job.kind].append(records[job.key]["entry"])
    write_json(manifest_path, manifest)
    for path in old_paths - paths:
        orphan = public / path
        if not orphan.is_dir() or orphan.is_symlink():
            orphan.unlink(missing_ok=True)
    for key in previous.keys() - records.keys():
        del cache[key][root_key]
        if not cache[key]:
            del cache[key]
    for key, record in records.items():
        cache.setdefault(key, {})[root_key] = record
    write_json(cache_path, cache)
    size = sum((public / path).stat().st_size for path in paths)
    print(f"共 {len(jobs)} 张，处理 {len(pending)} 张，跳过 {len(jobs) - len(pending)} 张，输出 {size:,} 字节")


def main():
    parser = argparse.ArgumentParser(description="生成作品集 WebP 图片和清单")
    parser.add_argument("--src", required=True, help="原始素材目录")
    parser.add_argument("--config", default="tools/images.config.json")
    parser.add_argument("--public", default="public")
    parser.add_argument("--manifest", default="src/data/images.json")
    parser.add_argument("--only", metavar="SLUG")
    parser.add_argument("--force", action="store_true")
    parser.add_argument("--jobs", type=int, default=max(1, (os.cpu_count() or 1) // 2), metavar="N")
    args = parser.parse_args()
    if args.jobs < 1:
        parser.error("--jobs 必须是正整数")
    try:
        run(args)
    except (OSError, ValueError, KeyError, TypeError, BadZipFile) as error:
        print(error, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
