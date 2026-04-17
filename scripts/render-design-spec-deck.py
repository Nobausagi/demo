#!/usr/bin/env python3
"""
render-design-spec-deck.py

edit-plan.json をもとに、以下のルールで最終 PPTX を生成する。

- 表紙: 参照PPTXの fixed cover をそのまま使い、タイトル等の可変テキストだけ差し替える
- 本文: 参照PPTXの fixed header をそのまま使い、本文エリアだけを新規生成して合成する

本文は過去スライドの本文を再利用せず、scripts/render-body-layouts.js が
plan / design-spec から body-only deck を作り、その図形群を fixed header に合成する。
"""

from __future__ import annotations

import argparse
import copy
import json
import re
import shutil
import subprocess
import sys
import tempfile
import zipfile
from datetime import datetime
from pathlib import Path

from lxml import etree as ET

ROOT = Path(__file__).resolve().parent.parent

P_NS = "http://schemas.openxmlformats.org/presentationml/2006/main"
A_NS = "http://schemas.openxmlformats.org/drawingml/2006/main"
R_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
REL_NS = "http://schemas.openxmlformats.org/package/2006/relationships"

NS = {
    "p": P_NS,
    "a": A_NS,
    "r": R_NS,
    "rel": REL_NS,
}

ET.register_namespace("a", A_NS)
ET.register_namespace("p", P_NS)
ET.register_namespace("r", R_NS)

DATE_RE = re.compile(r"^\d{4}[./-]\d{1,2}(?:[./-]\d{1,2})?$")
PAGE_RE = re.compile(r"^\d{1,3}$")


def parse_args():
    parser = argparse.ArgumentParser(description="edit plan から fixed cover/header 合成PPTXを生成")
    parser.add_argument("plan", help="plans/*-edit-plan.json")
    parser.add_argument("--output", help="出力先 .pptx")
    parser.add_argument(
        "--keep-body-output",
        help="body-only deck を残したい場合の出力先 .pptx",
    )
    return parser.parse_args()


def load_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def relative_to_root(path: Path) -> str:
    try:
        return str(path.resolve().relative_to(ROOT.resolve()))
    except ValueError:
        return str(path)


def resolve_from_root(raw_path: str | None, fallback: Path) -> Path:
    if not raw_path:
        return fallback
    path = Path(raw_path)
    return path if path.is_absolute() else (ROOT / path)


def default_output_path(plan_path: Path) -> Path:
    base = re.sub(r"-edit-plan$", "", plan_path.stem)
    return ROOT / "output" / f"{base}-deck.pptx"


def unzip_to_dir(pptx_path: Path, out_dir: Path):
    with zipfile.ZipFile(pptx_path, "r") as zf:
        zf.extractall(out_dir)


def pack_dir_to_pptx(input_dir: Path, output_path: Path):
    output_path.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(output_path, "w", zipfile.ZIP_DEFLATED) as zf:
        for file_path in sorted(input_dir.rglob("*")):
            if file_path.is_file():
                zf.write(file_path, file_path.relative_to(input_dir))


def get_next_slide_number(slides_dir: Path) -> int:
    existing = []
    for file_path in slides_dir.glob("slide*.xml"):
        match = re.match(r"slide(\d+)\.xml", file_path.name)
        if match:
            existing.append(int(match.group(1)))
    return max(existing) + 1 if existing else 1


def remove_notes_relationship(rels_path: Path):
    if not rels_path.exists():
        return
    tree = ET.parse(str(rels_path))
    root = tree.getroot()
    changed = False
    for rel in list(root):
        rel_type = rel.attrib.get("Type", "")
        if "notesSlide" in rel_type:
            root.remove(rel)
            changed = True
    if changed:
        tree.write(str(rels_path), encoding="utf-8", xml_declaration=True)


def add_slide_override(unpacked_dir: Path, slide_name: str):
    content_types_path = unpacked_dir / "[Content_Types].xml"
    tree = ET.parse(str(content_types_path))
    root = tree.getroot()
    part_name = f"/ppt/slides/{slide_name}"
    for node in root.findall("{*}Override"):
        if node.attrib.get("PartName") == part_name:
            return
    ET.SubElement(
        root,
        "Override",
        {
            "PartName": part_name,
            "ContentType": "application/vnd.openxmlformats-officedocument.presentationml.slide+xml",
        },
    )
    tree.write(str(content_types_path), encoding="utf-8", xml_declaration=True)


def add_presentation_slide_rel(unpacked_dir: Path, slide_name: str) -> str:
    rels_path = unpacked_dir / "ppt" / "_rels" / "presentation.xml.rels"
    tree = ET.parse(str(rels_path))
    root = tree.getroot()
    max_rid = 0
    for rel in root.findall("{*}Relationship"):
        rid = rel.attrib.get("Id", "")
        match = re.match(r"rId(\d+)$", rid)
        if match:
            max_rid = max(max_rid, int(match.group(1)))
    rid = f"rId{max_rid + 1}"
    ET.SubElement(
        root,
        f"{{{REL_NS}}}Relationship",
        {
            "Id": rid,
            "Type": "http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide",
            "Target": f"slides/{slide_name}",
        },
    )
    tree.write(str(rels_path), encoding="utf-8", xml_declaration=True)
    return rid


def duplicate_slide(unpacked_dir: Path, source_slide_number: int) -> tuple[Path, str]:
    slides_dir = unpacked_dir / "ppt" / "slides"
    rels_dir = slides_dir / "_rels"
    source_name = f"slide{source_slide_number}.xml"
    source_slide = slides_dir / source_name
    if not source_slide.exists():
        raise FileNotFoundError(f"複製元スライドが見つかりません: {source_slide}")

    next_num = get_next_slide_number(slides_dir)
    dest_name = f"slide{next_num}.xml"
    dest_slide = slides_dir / dest_name
    dest_rels = rels_dir / f"{dest_name}.rels"
    source_rels = rels_dir / f"{source_name}.rels"

    shutil.copy2(source_slide, dest_slide)
    if source_rels.exists():
        shutil.copy2(source_rels, dest_rels)
        remove_notes_relationship(dest_rels)

    add_slide_override(unpacked_dir, dest_name)
    rid = add_presentation_slide_rel(unpacked_dir, dest_name)
    return dest_slide, rid


def set_presentation_order(unpacked_dir: Path, ordered_rids: list[str]):
    pres_path = unpacked_dir / "ppt" / "presentation.xml"
    tree = ET.parse(str(pres_path))
    root = tree.getroot()
    sld_id_lst = root.find(".//p:sldIdLst", NS)
    if sld_id_lst is None:
        raise RuntimeError("presentation.xml に p:sldIdLst が見つかりません")

    for child in list(sld_id_lst):
        sld_id_lst.remove(child)

    base_id = 256
    for index, rid in enumerate(ordered_rids):
        sld_id_lst.append(
            ET.Element(
                f"{{{P_NS}}}sldId",
                {
                    "id": str(base_id + index),
                    f"{{{R_NS}}}id": rid,
                },
            )
        )
    tree.write(str(pres_path), encoding="utf-8", xml_declaration=True)


def nonempty_text_nodes(root) -> list[ET._Element]:
    nodes = []
    for node in root.findall(".//a:t", NS):
        if (node.text or "").strip():
            nodes.append(node)
    return nodes


def save_tree(root, output_path: Path):
    ET.ElementTree(root).write(str(output_path), encoding="utf-8", xml_declaration=True)


def replace_cover_texts(slide_path: Path, plan_slide: dict, page_number: int):
    root = ET.parse(str(slide_path)).getroot()
    nodes = nonempty_text_nodes(root)
    if not nodes:
        save_tree(root, slide_path)
        return

    title_text = (
        (plan_slide.get("bodyBlocks") or {}).get("headline", [None])[0]
        or plan_slide.get("title")
        or ""
    )
    subtitle_text = (
        (plan_slide.get("bodyBlocks") or {}).get("lead", [None])[0]
        or ""
    )
    date_text = datetime.now().strftime("%Y.%m.%d")

    page_nodes = [node for node in nodes if PAGE_RE.fullmatch((node.text or "").strip())]
    date_nodes = [node for node in nodes if DATE_RE.fullmatch((node.text or "").strip())]
    candidates = [node for node in nodes if node not in page_nodes and node not in date_nodes]

    keep_first = False
    if len(candidates) >= 3:
        first_text = (candidates[0].text or "").strip()
        second_text = (candidates[1].text or "").strip()
        keep_first = len(first_text) <= 24 and len(second_text) >= len(first_text) + 2

    title_index = 1 if keep_first and len(candidates) > 1 else 0
    if candidates and title_text:
        candidates[title_index].text = title_text

    subtitle_index = title_index + 1
    if subtitle_text and len(candidates) > subtitle_index:
        candidates[subtitle_index].text = subtitle_text

    if date_nodes:
        date_nodes[-1].text = date_text
    if page_nodes:
        page_nodes[-1].text = str(page_number)

    save_tree(root, slide_path)


def replace_content_header_texts(slide_path: Path, plan_slide: dict, page_number: int):
    root = ET.parse(str(slide_path)).getroot()
    nodes = nonempty_text_nodes(root)
    page_nodes = [node for node in nodes if PAGE_RE.fullmatch((node.text or "").strip())]
    non_page_nodes = [node for node in nodes if node not in page_nodes]
    header_title = (
        (plan_slide.get("bodyBlocks") or {}).get("headline", [None])[0]
        or plan_slide.get("title")
        or ""
    )
    if page_nodes:
        page_nodes[-1].text = str(page_number)
    if header_title and non_page_nodes:
        non_page_nodes[-1].text = header_title
    save_tree(root, slide_path)


def max_shape_id(slide_root) -> int:
    max_id = 1
    for node in slide_root.findall(".//p:cNvPr", NS):
        try:
            max_id = max(max_id, int(node.attrib.get("id", "1")))
        except ValueError:
            continue
    return max_id


def import_body_shapes(target_slide_path: Path, body_slide_path: Path):
    target_root = ET.parse(str(target_slide_path)).getroot()
    body_root = ET.parse(str(body_slide_path)).getroot()
    target_sp_tree = target_root.find(".//p:spTree", NS)
    body_sp_tree = body_root.find(".//p:spTree", NS)
    if target_sp_tree is None or body_sp_tree is None:
        raise RuntimeError("spTree の取得に失敗しました")

    imported = []
    for child in list(body_sp_tree):
        if child.tag in {f"{{{P_NS}}}nvGrpSpPr", f"{{{P_NS}}}grpSpPr"}:
            continue
        imported.append(copy.deepcopy(child))

    next_id = max_shape_id(target_root)
    for child in imported:
        for node in child.findall(".//p:cNvPr", NS):
            next_id += 1
            node.attrib["id"] = str(next_id)
        target_sp_tree.append(child)

    save_tree(target_root, target_slide_path)


def run_body_renderer(plan_path: Path, body_output: Path):
    cmd = [
        "node",
        str(ROOT / "scripts" / "render-body-layouts.js"),
        str(plan_path),
        str(body_output),
    ]
    subprocess.run(cmd, cwd=ROOT, check=True)


def run_clean(unpacked_dir: Path):
    clean_script = ROOT / ".claude" / "skills" / "pptx" / "scripts" / "clean.py"
    subprocess.run(["python3", str(clean_script), str(unpacked_dir)], cwd=ROOT, check=True)


def render(plan_path: Path, output_path: Path, keep_body_output: Path | None):
    plan = load_json(plan_path)
    company = plan.get("company")
    if not company:
        raise RuntimeError("plan に company がありません")

    reference_pptx = resolve_from_root(
        plan.get("referencePptx"),
        ROOT / "references" / company / "reference.pptx",
    )
    fixed_dir = ROOT / "references" / company / "fixed-slides"
    fixed_index_path = ROOT / "references" / company / "fixed-slides-index.json"

    if not reference_pptx.exists():
        raise FileNotFoundError(f"参照PPTXが見つかりません: {reference_pptx}")
    if not fixed_index_path.exists():
        raise FileNotFoundError(f"fixed-slides-index.json が見つかりません: {fixed_index_path}")

    fixed_index = load_json(fixed_index_path)
    if "title" not in fixed_index or "content-tpl" not in fixed_index:
        raise RuntimeError("fixed-slides-index.json に title / content-tpl が揃っていません")

    title_slide_number = int(fixed_index["title"]["slideIndex"])
    content_slide_number = int(fixed_index["content-tpl"]["slideIndex"])
    title_template = fixed_dir / "title.xml"
    content_template = fixed_dir / "content-tpl.xml"
    if not title_template.exists() or not content_template.exists():
        raise FileNotFoundError("fixed-slides/title.xml または content-tpl.xml が見つかりません")

    with tempfile.TemporaryDirectory(prefix="render-design-spec-") as tmp:
        tmpdir = Path(tmp)
        reference_dir = tmpdir / "reference"
        body_dir = tmpdir / "body"
        body_output = keep_body_output or (tmpdir / "body-only.pptx")

        run_body_renderer(plan_path, body_output)
        unzip_to_dir(reference_pptx, reference_dir)
        unzip_to_dir(body_output, body_dir)

        ordered_rids: list[str] = []
        slides = plan.get("slides", [])
        for slide_index, plan_slide in enumerate(slides, start=1):
            surface_mode = (plan_slide.get("surfaceMode") or {}).get("type")
            if surface_mode == "fixed-cover-exact-reuse":
                target_slide_path, rid = duplicate_slide(reference_dir, title_slide_number)
                target_slide_path.write_bytes(title_template.read_bytes())
                replace_cover_texts(target_slide_path, plan_slide, slide_index)
            else:
                target_slide_path, rid = duplicate_slide(reference_dir, content_slide_number)
                target_slide_path.write_bytes(content_template.read_bytes())
                replace_content_header_texts(target_slide_path, plan_slide, slide_index)
                body_slide_path = body_dir / "ppt" / "slides" / f"slide{slide_index}.xml"
                if not body_slide_path.exists():
                    raise FileNotFoundError(f"body-only slide が見つかりません: {body_slide_path}")
                import_body_shapes(target_slide_path, body_slide_path)
            ordered_rids.append(rid)

        set_presentation_order(reference_dir, ordered_rids)
        run_clean(reference_dir)
        pack_dir_to_pptx(reference_dir, output_path)


def main():
    args = parse_args()
    plan_path = Path(args.plan).resolve()
    if not plan_path.exists():
        print(f"[ERROR] plan が見つかりません: {plan_path}", file=sys.stderr)
        sys.exit(1)

    output_path = Path(args.output).resolve() if args.output else default_output_path(plan_path)
    keep_body_output = Path(args.keep_body_output).resolve() if args.keep_body_output else None

    render(plan_path, output_path, keep_body_output)
    print(f"✓ deck を保存: {relative_to_root(output_path)}")
    if keep_body_output:
        print(f"✓ body-only deck を保存: {relative_to_root(keep_body_output)}")


if __name__ == "__main__":
    main()
