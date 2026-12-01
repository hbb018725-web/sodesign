import base64
from io import BytesIO
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest
from zipfile import ZipFile, ZipInfo

from PIL import Image, ImageDraw


TOOLS = Path(__file__).resolve().parents[1]
WIDTHS = [640, 1280, 1920, 2560]


class GBKMember(ZipInfo):
    def _encodeFilenameFlags(self):
        return self.filename.encode("gbk"), self.flag_bits & ~0x800


class CP437Member(ZipInfo):
    def _encodeFilenameFlags(self):
        return self.filename.encode("cp437"), self.flag_bits & ~0x800


def image_entry(image_id, file, **fields):
    return {"id": image_id, "file": file, "room": "客厅", **fields}


def project(*images, drawings=()):
    return {"images": list(images), "drawings": list(drawings)}


class WorkTreeTest(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        self.source = self.root / "originals"
        self.source.mkdir()
        self.tools = self.root / "tools"
        self.tools.mkdir()
        for name in ("build_images.py", "render_pdf.swift"):
            shutil.copyfile(TOOLS / name, self.tools / name)
        self.public = self.root / "public"
        self.manifest = self.root / "src" / "data" / "images.json"

    def png(self, name, size, color=(24, 60, 120)):
        target = self.source / name
        Image.new("RGB", size, color).save(target)
        return target

    def config(self, *, widths=WIDTHS, quality=78, **projects):
        config = {"widths": widths, "quality": quality, "projects": projects}
        (self.tools / "images.config.json").write_text(json.dumps(config, ensure_ascii=False), encoding="utf-8")

    def build(self, *options, success=True):
        process = subprocess.run(
            [sys.executable, "tools/build_images.py", "--src", str(self.source), "--jobs", "1", *options],
            cwd=self.root, capture_output=True, text=True, timeout=120,
        )
        if success:
            self.assertEqual(process.returncode, 0, process.stdout + process.stderr)
        else:
            self.assertNotEqual(process.returncode, 0, process.stdout + process.stderr)
        return process

    def read_manifest(self):
        return json.loads(self.manifest.read_text(encoding="utf-8"))


class ImageTests(WorkTreeTest):
    def test_variants_manifest_and_no_upscaling(self):
        self.png("wide.png", (2700, 270))
        self.png("medium.png", (1590, 318))
        self.png("small.png", (319, 101))
        self.config(home=project(
            image_entry("wide", "wide.png", floor="二层", alt="起居区"),
            image_entry("small", "small.png"), image_entry("medium", "medium.png"),
        ))

        result = self.build("--jobs", "2")
        self.assertIn("共 3 张，处理 3 张，跳过 0 张", result.stdout)
        manifest_text = self.manifest.read_text(encoding="utf-8")
        self.assertIn('\n "home":', manifest_text)
        self.assertIn("起居区", manifest_text)
        self.assertEqual(list(self.read_manifest()), ["home"])
        home = self.read_manifest()["home"]
        self.assertEqual(home["drawings"], [])
        wide, small, medium = home["images"]
        self.assertEqual([item["id"] for item in home["images"]], ["wide", "small", "medium"])
        self.assertEqual(set(wide), {"id", "room", "floor", "alt", "width", "height", "color", "lqip", "src", "srcset"})
        self.assertEqual(wide["floor"], "二层")
        self.assertEqual(wide["alt"], "起居区")
        self.assertEqual(wide["color"], "#183C78")
        self.assertNotIn("floor", small)
        self.assertEqual(small["alt"], "客厅")
        files = set()
        for entry, size, widths, nearest in (
            (wide, (2700, 270), WIDTHS, 1920), (small, (319, 101), [319], 319),
            (medium, (1590, 318), [640, 1280], 1280),
        ):
            self.assertEqual((entry["width"], entry["height"]), size)
            self.assertEqual(entry["src"], f"/img/home/{entry['id']}-{nearest}.webp")
            self.assertEqual([variant["w"] for variant in entry["srcset"]], widths)
            for variant in entry["srcset"]:
                width = variant["w"]
                self.assertEqual(variant["src"], f"/img/home/{entry['id']}-{width}.webp")
                path = self.public / variant["src"].lstrip("/")
                files.add(path)
                with Image.open(path) as image:
                    self.assertEqual(image.format, "WEBP")
                    self.assertEqual(image.size, (width, round(size[1] * width / size[0])))
            prefix, content = entry["lqip"].split(",", 1)
            self.assertEqual(prefix, "data:image/webp;base64")
            with Image.open(BytesIO(base64.b64decode(content))) as preview:
                self.assertEqual((preview.format, preview.width), ("WEBP", 24))
        self.assertEqual(set(self.public.rglob("*.webp")), files)
        self.assertIn(f"输出 {sum(path.stat().st_size for path in files):,} 字节", result.stdout)

    def test_zip_matches_gbk_utf8_and_cp437_names(self):
        name = "一层/客厅.png"
        utf8_name = "书房🖼.png"
        cp437_name = "é-office.png"
        png = self.png("zip-input.png", (701, 211)).read_bytes()
        zip_path = self.source / "images.zip"

        def write_archive(extra=False):
            with ZipFile(zip_path, "w") as archive:
                archive.writestr(GBKMember(name), png)
                archive.writestr(utf8_name, png)
                archive.writestr(CP437Member(cp437_name), png)
                if extra:
                    archive.writestr("unrelated.txt", "extra archive member")

        write_archive()
        with ZipFile(zip_path) as archive:
            gbk, utf8, cp437 = archive.infolist()
            self.assertFalse(gbk.flag_bits & 0x800)
            self.assertEqual(gbk.filename.encode("cp437"), name.encode("gbk"))
            self.assertTrue(utf8.flag_bits & 0x800)
            self.assertFalse(cp437.flag_bits & 0x800)
            with self.assertRaises(UnicodeDecodeError):
                cp437.filename.encode("cp437").decode("gbk")
        self.config(home=project(*(
            {"id": image_id, "zip": "images.zip", "member": member, "room": "客厅", "floor": "一层"}
            for image_id, member in (("gbk", name), ("utf8", utf8_name), ("cp437", cp437_name))
        )))
        self.build("--jobs", "2")
        images = self.read_manifest()["home"]["images"]
        self.assertEqual([image["width"] for image in images], [701, 701, 701])
        self.assertTrue((self.public / "img/home/gbk-640.webp").is_file())
        write_archive(extra=True)
        self.assertIn("跳过 3 张", self.build().stdout)
        self.assertEqual(sorted(path.name for path in self.source.iterdir()), ["images.zip", "zip-input.png"])

    def test_incremental_force_missing_variant_and_changed_inputs(self):
        self.png("plain.png", (1300, 200))
        entry = image_entry("plain", "plain.png")
        self.config(home=project(entry))
        self.assertIn("home/plain  处理", self.build().stdout)
        variant = self.public / "img/home/plain-1280.webp"
        before = variant.stat().st_mtime_ns
        manifest = self.read_manifest()
        self.manifest.unlink()
        self.assertIn("home/plain  跳过", self.build().stdout)
        self.assertEqual(variant.stat().st_mtime_ns, before)
        self.assertEqual(self.read_manifest(), manifest)
        self.assertIn("home/plain  处理", self.build("--force").stdout)
        variant.unlink()
        self.assertIn("home/plain  处理", self.build().stdout)
        self.assertTrue(variant.is_file())
        self.png("plain.png", (1300, 200), (100, 51, 5))
        self.assertIn("home/plain  处理", self.build().stdout)
        self.assertEqual(self.read_manifest()["home"]["images"][0]["color"], "#643305")
        self.config(home=project({**entry, "alt": "说明"}))
        self.assertIn("home/plain  处理", self.build().stdout)
        self.assertEqual(self.read_manifest()["home"]["images"][0]["alt"], "说明")

    def test_reports_all_missing_before_writing(self):
        self.png("present.png", (700, 200))
        with ZipFile(self.source / "present.zip", "w") as archive:
            archive.writestr("unused.png", b"")
        self.config(home=project(
            image_entry("present", "present.png"), image_entry("absent", "missing.png"),
            {"id": "zip-member", "zip": "present.zip", "member": "无图.png", "room": "厨房"},
            {"id": "zip-file", "zip": "missing.zip", "member": "无图.png", "room": "厨房"},
            drawings=[{"id": "plan", "pdf": "missing.pdf", "page": 1, "room": "平面图"}],
        ))
        result = self.build(success=False)
        for missing in ("home/absent", "missing.png", "home/zip-member", "无图.png", "home/zip-file",
                        "missing.zip", "home/plan", "missing.pdf"):
            self.assertIn(missing, result.stderr)
        self.assertEqual(result.stdout, "")
        for path in (self.public, self.manifest, self.tools / ".image-cache.json"):
            self.assertFalse(path.exists(), path)

    def test_only_preserves_other_slug_and_cleans_owned_outputs(self):
        self.png("photo.png", (1300, 200))
        other_source = self.png("other.png", (720, 180))
        keep = image_entry("keep", "photo.png")
        self.config(home=project(keep, image_entry("remove", "photo.png")), other=project(image_entry("other", "other.png")))
        self.build()
        home = self.public / "img/home"
        unrelated = home / "handmade-640.webp"
        unrelated.write_bytes(b"different pipeline")
        (home / "remove.png").write_bytes(b"unrelated")
        saved_other = self.read_manifest()["other"]
        other_file = self.public / "img/other/other-640.webp"
        other_mtime = other_file.stat().st_mtime_ns
        other_source.unlink()
        self.config(widths=[640], home=project(keep), other=project(image_entry("different", "missing.png")))
        result = self.build("--only", "home", "--force")
        self.assertNotIn("other/", result.stdout)
        self.assertEqual({path.name for path in home.iterdir()}, {"keep-640.webp", "handmade-640.webp", "remove.png"})
        self.assertEqual(unrelated.read_bytes(), b"different pipeline")
        self.assertEqual(self.read_manifest()["other"], saved_other)
        self.assertEqual(other_file.stat().st_mtime_ns, other_mtime)
        self.config(widths=[640], home=project(keep))
        self.build()
        self.assertFalse(other_file.exists())
        self.assertNotIn("other", self.read_manifest())

    def test_refuses_to_overwrite_source(self):
        png = self.png("original.png", (700, 200))
        before = png.read_bytes()
        self.config(home=project(image_entry("original", png.name)))
        result = self.build("--manifest", str(png), success=False)
        self.assertIn("输出路径不能位于 --src 下", result.stderr)
        self.assertEqual(png.read_bytes(), before)
        self.assertFalse(self.public.exists())


class DrawingTests(WorkTreeTest):
    @classmethod
    def setUpClass(cls):
        if shutil.which("swift") is None:
            raise unittest.SkipTest("找不到 swift")
        probe = subprocess.run(
            ["swift", "-e", "import PDFKit; import CoreGraphics; import ImageIO"],
            capture_output=True, text=True, timeout=60,
        )
        if probe.returncode:
            raise unittest.SkipTest("Swift 无法加载 PDFKit/CoreGraphics/ImageIO：\n" + probe.stderr.strip())

    def pdf(self):
        first = Image.new("RGB", (60, 120), "white")
        second = Image.new("RGB", (120, 60), "black")
        draw = ImageDraw.Draw(second)
        draw.rectangle((0, 0, 59, 29), fill="red")
        draw.rectangle((60, 0, 119, 29), fill="green")
        draw.rectangle((0, 30, 59, 59), fill="blue")
        path = self.source / "plans.pdf"
        first.save(path, save_all=True, append_images=[second])
        return path

    def render(self, pdf, page, width):
        return subprocess.run(
            ["swift", str(self.tools / "render_pdf.swift"), str(pdf), str(page), str(self.root / "page.png"), str(width)],
            cwd=self.root, capture_output=True, text=True, timeout=60,
        )

    def test_drawing_page_clockwise_rotation_and_crop(self):
        pdf = self.pdf()
        self.config(home=project(drawings=[{
            "id": "plan", "pdf": pdf.name, "page": 2, "room": "平面图", "rotate": 90, "crop": [0, 0, 0.5, 0.75],
        }]))
        self.build()
        entry, = self.read_manifest()["home"]["drawings"]
        self.assertEqual((entry["width"], entry["height"]), (750, 2250))
        self.assertEqual(entry["alt"], "平面图")
        self.assertEqual(entry["srcset"], [{"w": 640, "src": "/img/home/drawings/plan-640.webp"}])
        with Image.open(self.public / entry["src"].lstrip("/")) as image:
            self.assertEqual(image.size, (640, 1920))
            r, g, b = image.getpixel((300, 300))
            self.assertLess(max(r, g), 30)
            self.assertGreater(b, 200)
            self.assertLess(max(image.getpixel((300, 1700))), 30)

    def test_swift_rejects_out_of_range_pages(self):
        pdf = self.pdf()
        for page in (0, 3):
            with self.subTest(page=page):
                result = self.render(pdf, page, 120)
                self.assertNotEqual(result.returncode, 0)
                self.assertIn(f"页码 {page} 超出范围", result.stderr)
                self.assertFalse((self.root / "page.png").exists())

    def test_swift_honors_page_rotation_and_uses_white_background(self):
        red_rectangle = b"1 0 0 rg 0 30 60 30 re f\n"
        objects = [
            b"<< /Type /Catalog /Pages 2 0 R >>",
            b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
            b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 120 60] /Rotate 90 /Contents 4 0 R >>",
            f"<< /Length {len(red_rectangle)} >>\nstream\n".encode() + red_rectangle + b"endstream",
        ]
        data = bytearray(b"%PDF-1.4\n")
        offsets = []
        for number, obj in enumerate(objects, 1):
            offsets.append(len(data))
            data += f"{number} 0 obj\n".encode() + obj + b"\nendobj\n"
        xref = len(data)
        data += b"xref\n0 5\n0000000000 65535 f \n"
        for offset in offsets:
            data += f"{offset:010d} 00000 n \n".encode()
        data += f"trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode()
        pdf = self.source / "rotated.pdf"
        pdf.write_bytes(data)
        result = self.render(pdf, 1, 120)
        self.assertEqual(result.returncode, 0, result.stderr)
        with Image.open(self.root / "page.png") as image:
            self.assertEqual(image.size, (120, 240))
            self.assertEqual(image.getpixel((30, 60)), (255, 255, 255))
            self.assertEqual(image.getpixel((90, 60)), (255, 0, 0))


if __name__ == "__main__":
    unittest.main()
