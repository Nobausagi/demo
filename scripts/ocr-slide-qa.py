#!/usr/bin/env python3
from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import tempfile
import time
import zipfile
from pathlib import Path

from lxml import etree
from PIL import Image
from pypdf import PdfReader, PdfWriter

from pptx_text_fit import fit_shape_text, infer_shape_constraints

ROOT = Path(__file__).resolve().parent.parent
NS_A = "http://schemas.openxmlformats.org/drawingml/2006/main"
NS_P = "http://schemas.openxmlformats.org/presentationml/2006/main"


def parse_args():
    p = argparse.ArgumentParser()
    p.add_argument("pptx")
    p.add_argument("--constraints")
    p.add_argument("--report")
    p.add_argument("--refit-output")
    p.add_argument("--threshold", type=float, default=0.22)
    return p.parse_args()


def run(cmd, **kwargs):
    return subprocess.run(cmd, check=True, text=True, **kwargs)


def export_pptx_to_pdf(pptx: Path, pdf_path: Path):
    export_pdf = pptx.with_name(f"{pptx.stem}.qa-export.pdf")
    if export_pdf.exists():
        export_pdf.unlink()
    script = f'''
tell application "Microsoft PowerPoint"
  activate
  open POSIX file "{pptx}"
  delay 3
  save active presentation in POSIX file "{export_pdf}" as save as PDF
  delay 5
  close active presentation saving no
end tell
'''
    for attempt in range(3):
        if export_pdf.exists():
            export_pdf.unlink()
        run(["osascript", "-e", script], timeout=90)
        for _ in range(20):
            if export_pdf.exists() and export_pdf.stat().st_size > 0:
                pdf_path.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(export_pdf, pdf_path)
                return
            time.sleep(1)
        if attempt == 2:
            raise FileNotFoundError(f"PowerPoint PDF export did not produce file: {export_pdf}")


def split_pdf(pdf_path: Path, out_dir: Path):
    reader = PdfReader(str(pdf_path))
    out_dir.mkdir(parents=True, exist_ok=True)
    outputs = []
    for i, page in enumerate(reader.pages, start=1):
        writer = PdfWriter()
        writer.add_page(page)
        out = out_dir / f"slide-{i:02d}.pdf"
        with out.open("wb") as fh:
            writer.write(fh)
        outputs.append(out)
    return outputs


def render_pdf_page(pdf_path: Path, png_path: Path):
    run(["sips", "-s", "format", "png", str(pdf_path), "--out", str(png_path)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def load_constraints(path: Path | None):
    if not path or not path.exists():
        return {}
    obj = json.loads(path.read_text(encoding="utf-8"))
    return obj.get("slides", {})


def extract_shapes(pptx: Path):
    shapes_by_slide = {}
    with zipfile.ZipFile(pptx) as zf:
        pres = etree.fromstring(zf.read("ppt/presentation.xml"))
        sld_sz = pres.get("cx"), pres.get("cy")
        if sld_sz == (None, None):
            size_el = pres.find(f".//{{{NS_P}}}sldSz")
            slide_cx = int(size_el.get("cx"))
            slide_cy = int(size_el.get("cy"))
        else:
            slide_cx = int(sld_sz[0])
            slide_cy = int(sld_sz[1])

        slide_names = [n for n in zf.namelist() if re.fullmatch(r"ppt/slides/slide\d+\.xml", n)]
        for name in sorted(slide_names, key=lambda x: int(re.search(r"slide(\d+)\.xml", x).group(1))):
            slide_no = int(re.search(r"slide(\d+)\.xml", name).group(1))
            root = etree.fromstring(zf.read(name))
            items = []
            for shape_index, sp in enumerate(root.findall(f".//{{{NS_P}}}sp"), start=1):
                tx = sp.find(f"./{{{NS_P}}}txBody")
                if tx is None:
                    continue
                texts = []
                for p in tx.findall(f"./{{{NS_A}}}p"):
                    runs = p.findall(f"./{{{NS_A}}}r")
                    text = "".join((r.findtext(f"./{{{NS_A}}}t") or "") for r in runs).strip()
                    if text:
                        texts.append(text)
                if not texts:
                    continue
                xfrm = sp.find(f".//{{{NS_A}}}xfrm")
                off = xfrm.find(f"./{{{NS_A}}}off") if xfrm is not None else None
                ext = xfrm.find(f"./{{{NS_A}}}ext") if xfrm is not None else None
                if off is None or ext is None:
                    continue
                items.append({
                    "shape_index": shape_index,
                    "texts": texts,
                    "x": int(off.get("x")),
                    "y": int(off.get("y")),
                    "cx": int(ext.get("cx")),
                    "cy": int(ext.get("cy")),
                    "constraints": infer_shape_constraints(sp),
                })
            shapes_by_slide[slide_no] = {
                "slide_size": {"cx": slide_cx, "cy": slide_cy},
                "shapes": items,
            }
    return shapes_by_slide


def crop_box(shape, slide_size, img_size, pad=8):
    sx = img_size[0] / slide_size["cx"]
    sy = img_size[1] / slide_size["cy"]
    left = max(0, int(shape["x"] * sx) - pad)
    top = max(0, int(shape["y"] * sy) - pad)
    right = min(img_size[0], int((shape["x"] + shape["cx"]) * sx) + pad)
    bottom = min(img_size[1], int((shape["y"] + shape["cy"]) * sy) + pad)
    return left, top, right, bottom


def analyze_crop(image: Image.Image):
    gray = image.convert("L")
    w, h = gray.size
    px = gray.load()
    dark_rows = []
    dark_cols = []
    for y in range(h):
        cnt = 0
        for x in range(w):
            if px[x, y] < 210:
                cnt += 1
        dark_rows.append(cnt)
    for x in range(w):
        cnt = 0
        for y in range(h):
            if px[x, y] < 210:
                cnt += 1
        dark_cols.append(cnt)

    row_threshold = max(2, int(w * 0.02))
    groups = []
    start = None
    for i, cnt in enumerate(dark_rows):
        if cnt >= row_threshold and start is None:
            start = i
        elif cnt < row_threshold and start is not None:
            groups.append((start, i - 1))
            start = None
    if start is not None:
        groups.append((start, len(dark_rows) - 1))

    touches_bottom = any(cnt >= row_threshold for cnt in dark_rows[max(0, h - max(3, h // 20)):])
    col_threshold = max(2, int(h * 0.02))
    touches_right = any(cnt >= col_threshold for cnt in dark_cols[max(0, w - max(3, w // 20)):])
    return {
        "line_groups": groups,
        "line_count": len(groups),
        "touches_bottom": touches_bottom,
        "touches_right": touches_right,
    }


def maybe_ocr(image_path: Path):
    try:
        result = subprocess.run(
            ["tesseract", str(image_path), "stdout", "--psm", "6", "-l", "eng"],
            check=True,
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            text=True,
        )
        return result.stdout.strip()
    except Exception:
        return ""


def build_report(pptx: Path, constraints_path: Path | None, threshold: float, workdir: Path):
    pdf_path = workdir / f"{pptx.stem}.pdf"
    export_pptx_to_pdf(pptx, pdf_path)

    page_pdf_dir = workdir / "pdf-pages"
    page_png_dir = workdir / "png-pages"
    page_png_dir.mkdir(parents=True, exist_ok=True)
    page_pdfs = split_pdf(pdf_path, page_pdf_dir)
    for page_pdf in page_pdfs:
        render_pdf_page(page_pdf, page_png_dir / f"{page_pdf.stem}.png")

    pptx_shapes = extract_shapes(pptx)
    constraints = load_constraints(constraints_path)
    report = {"pptx": str(pptx), "slides": []}
    for slide_no, slide_info in sorted(pptx_shapes.items()):
        img_path = page_png_dir / f"slide-{slide_no:02d}.png"
        if not img_path.exists():
            continue
        image = Image.open(img_path)
        slide_entry = {"slide_no": slide_no, "issues": []}
        slide_constraints = constraints.get(str(slide_no), [])
        by_index = {item["shape_index"]: item for item in slide_constraints}

        for shape in slide_info["shapes"]:
            box = crop_box(shape, slide_info["slide_size"], image.size)
            crop = image.crop(box)
            analysis = analyze_crop(crop)
            c = by_index.get(shape["shape_index"], {})
            max_lines = c.get("max_lines", shape["constraints"]["max_lines"])
            single_line = c.get("single_line", shape["constraints"]["single_line"])
            flagged = (
                analysis["line_count"] > max_lines
                or (single_line and analysis["line_count"] > 1)
                or analysis["touches_bottom"]
                or analysis["touches_right"]
            )
            if flagged:
                crop_path = workdir / f"slide-{slide_no:02d}-shape-{shape['shape_index']:02d}.png"
                crop.save(crop_path)
                slide_entry["issues"].append({
                    "shape_index": shape["shape_index"],
                    "expected_text": " ".join(shape["texts"]),
                    "line_count": analysis["line_count"],
                    "max_lines": max_lines,
                    "single_line": single_line,
                    "touches_bottom": analysis["touches_bottom"],
                    "touches_right": analysis["touches_right"],
                    "ocr_text": maybe_ocr(crop_path),
                    "crop_path": str(crop_path),
                })
        report["slides"].append(slide_entry)
    return report


def refit_flagged_shapes(pptx: Path, report: dict, output: Path):
    issues_by_slide = {}
    for slide in report["slides"]:
        issues_by_slide[slide["slide_no"]] = {item["shape_index"] for item in slide["issues"]}

    with tempfile.TemporaryDirectory(prefix="qa-refit-") as tmp:
        tmpdir = Path(tmp)
        with zipfile.ZipFile(pptx) as zf:
            zf.extractall(tmpdir)

        for slide_no, shape_indexes in issues_by_slide.items():
            if not shape_indexes:
                continue
            slide_path = tmpdir / "ppt" / "slides" / f"slide{slide_no}.xml"
            root = etree.fromstring(slide_path.read_bytes())
            for idx, sp in enumerate(root.findall(f".//{{{NS_P}}}sp"), start=1):
                if idx not in shape_indexes:
                    continue
                if sp.find(f"./{{{NS_P}}}txBody") is None:
                    continue
                constraints = infer_shape_constraints(sp)
                constraints["max_lines"] = max(1, constraints["max_lines"])
                fit_shape_text(sp, constraints)
                for rpr in sp.findall(f".//{{{NS_A}}}rPr"):
                    sz = rpr.get("sz")
                    if sz:
                        rpr.set("sz", str(max(900, int(int(sz) * 0.92))))
                for rpr in sp.findall(f".//{{{NS_A}}}endParaRPr"):
                    sz = rpr.get("sz")
                    if sz:
                        rpr.set("sz", str(max(900, int(int(sz) * 0.92))))
            slide_path.write_bytes(etree.tostring(root, xml_declaration=True, encoding="UTF-8"))

        output.parent.mkdir(parents=True, exist_ok=True)
        if output.exists():
            output.unlink()
        with zipfile.ZipFile(output, "w", zipfile.ZIP_DEFLATED) as zf:
            for file_path in sorted(tmpdir.rglob("*")):
                if file_path.is_file():
                    zf.write(file_path, file_path.relative_to(tmpdir))


def main():
    args = parse_args()
    pptx = Path(args.pptx).resolve()
    constraints_path = Path(args.constraints).resolve() if args.constraints else None
    report_path = Path(args.report).resolve() if args.report else ROOT / "output" / f"{pptx.stem}-qa-report.json"

    with tempfile.TemporaryDirectory(prefix="ocr-qa-") as tmp:
        workdir = Path(tmp)
        report = build_report(pptx, constraints_path, args.threshold, workdir)
        report_path.parent.mkdir(parents=True, exist_ok=True)
        report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f"✓ QA report: {report_path}")

        if args.refit_output:
            refit_output = Path(args.refit_output).resolve()
            refit_flagged_shapes(pptx, report, refit_output)
            print(f"✓ Refit PPTX: {refit_output}")


if __name__ == "__main__":
    main()
