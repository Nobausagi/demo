#!/usr/bin/env python3
"""
extract-slide-pattern-bank.py

複数の参照PPTXから、各スライドの配置・要素・文字量を
slide-pattern-bank.json / slide-pattern-bank.md として保存する。

目的:
  - 汎用 patterns/ を使わず、参照PPTXそのものを layout として扱う
  - 各 slide の bbox / text / shape / image 情報を JSON 化する
  - company skill が「近い参照 slide を選んで差し替える」ための材料にする
"""

import argparse
import json
import re
import sys
import zipfile
from collections import Counter
from pathlib import Path

EMU_PER_INCH = 914400


def inches(emu):
    return round(emu / EMU_PER_INCH, 3)


def build_theme_map(zf):
    theme_map = {}
    for candidate in ("ppt/theme/theme1.xml", "ppt/theme/theme2.xml"):
        if candidate not in zf.namelist():
            continue
        xml = zf.read(candidate).decode("utf-8", errors="ignore")
        for tag in [
            "dk1", "lt1", "dk2", "lt2",
            "accent1", "accent2", "accent3",
            "accent4", "accent5", "accent6",
        ]:
            m = re.search(
                rf'<a:{tag}[^>]*>.*?(?:<a:srgbClr val="([0-9A-Fa-f]{{6}})"|<a:sysClr[^>]+lastClr="([0-9A-Fa-f]{{6}})")',
                xml,
                re.S,
            )
            if m:
                theme_map[tag] = (m.group(1) or m.group(2)).upper()
        break
    return theme_map


def resolve_color(xml_fragment, theme_map):
    if not xml_fragment:
        return None
    m = re.search(r'<a:srgbClr\s+val="([0-9A-Fa-f]{6})"', xml_fragment)
    if m:
        return m.group(1).upper()
    m = re.search(r'<a:schemeClr\s+val="([^"]+)"', xml_fragment)
    if m:
        return theme_map.get(m.group(1))
    return None


def extract_slide_size(zf):
    prs_xml = zf.read("ppt/presentation.xml").decode("utf-8", errors="ignore")
    m = re.search(r'<p:sldSz\s+cx="(\d+)"\s+cy="(\d+)"', prs_xml)
    if not m:
        return {"cx_emu": 9144000, "cy_emu": 5143500, "w_inch": 10.0, "h_inch": 5.625}
    cx = int(m.group(1))
    cy = int(m.group(2))
    return {"cx_emu": cx, "cy_emu": cy, "w_inch": inches(cx), "h_inch": inches(cy)}


def extract_xfrm(xml):
    xfrm = re.search(r'<a:xfrm[^>]*>(.*?)</a:xfrm>', xml, re.S)
    if not xfrm:
        return None
    body = xfrm.group(1)
    off = re.search(r'<a:off\s+x="(-?\d+)"\s+y="(-?\d+)"', body)
    ext = re.search(r'<a:ext\s+cx="(\d+)"\s+cy="(\d+)"', body)
    if not off or not ext:
        return None
    return {
        "x": inches(int(off.group(1))),
        "y": inches(int(off.group(2))),
        "w": inches(int(ext.group(1))),
        "h": inches(int(ext.group(2))),
    }


def classify_use_case(texts, text_count, image_count, shape_count):
    joined = " ".join(texts)
    lowered = joined.lower()
    has_date = bool(re.search(r"\b20\d{2}[./-]\d{1,2}[./-]\d{1,2}\b", joined) or re.search(r"\b\d{4}\.\d{2}\.\d{2}\b", joined))
    has_agenda_word = any(key in lowered for key in ["agenda", "目次", "アジェンダ", "overview"])

    if text_count <= 10 and has_agenda_word:
        return "agenda"
    if text_count <= 6 and has_date and any(len(t) >= 8 for t in texts):
        return "title"
    if any(key in lowered for key in ["appendix", "thank", "ありがとうございました", "ネクストアクション", "next action"]):
        return "closing"
    if any(key in lowered for key in ["ロードマップ", "timeline", "step", "phase", "month"]):
        return "timeline"
    if any(key in lowered for key in ["compare", "比較", "vs"]):
        return "compare"
    if any(key in lowered for key in ["kpi", "成果", "実績", "%", "roi", "指標"]):
        return "stats"
    if text_count <= 6 and len(joined) < 90:
        return "section-or-message"
    if image_count >= 1 and text_count >= 4:
        return "image-plus-text"
    if shape_count >= 6 and text_count >= 6:
        return "cards-or-grid"
    if text_count >= 12:
        return "content-heavy"
    return "general-content"


def infer_layout_family(elements, preview):
    image_count = sum(1 for elem in elements if elem["kind"] == "image")
    text_count = sum(1 for elem in elements if elem["kind"] in ("text-shape", "textual-shape"))
    lowered = preview.lower()

    if image_count >= 1 and text_count <= 3:
        return "hero-image"
    if image_count >= 1 and text_count >= 4:
        return "image-with-body"
    if any(key in lowered for key in ["compare", "比較", "vs"]):
        return "comparison"
    if len(elements) >= 7:
        return "dense-composition"
    if text_count <= 2 and len(preview) < 90:
        return "cover-or-divider"
    return "general"


def score_layout_candidate(use_case, preview, elements):
    text_boxes = [elem for elem in elements if elem["kind"] in ("text-shape", "textual-shape")]
    image_count = sum(1 for elem in elements if elem["kind"] == "image")
    score = 0
    preview_len = len(preview)

    if use_case in ["agenda", "timeline", "stats", "compare"]:
        if 3 <= len(text_boxes) <= 8:
            score += 3
        if len(elements) >= 4:
            score += 2
    elif use_case in ["section-or-message", "closing"]:
        if preview_len <= 100:
            score += 3
        if len(text_boxes) <= 3:
            score += 2
    else:
        if 2 <= len(text_boxes) <= 8:
            score += 2

    if image_count >= 1:
        score += 1
    if preview_len > 0:
        score += 1
    if preview_len > 220:
        score -= 2

    return score


def infer_text_role(parsed, slide_size):
    if not parsed.get("text"):
        return None

    bbox = parsed["bbox"]
    slide_h = slide_size["h_inch"]
    slide_w = slide_size["w_inch"]
    x = bbox["x"]
    y = bbox["y"]
    w = bbox["w"]
    h = bbox["h"]
    text = parsed["text"].strip()
    lines = parsed.get("textLines") or []
    font_sizes = parsed.get("fontSizesPt") or []
    max_font = max(font_sizes) if font_sizes else 0

    if y >= slide_h * 0.88 and x >= slide_w * 0.82 and len(text) <= 8:
        return "page-number"
    if y <= slide_h * 0.16 and len(text) <= 20 and h <= 0.7:
        return "brand-mark"
    if y >= slide_h * 0.84 and h <= 0.8:
        return "footer"
    if max_font >= 26 or (y <= slide_h * 0.42 and h >= 0.5 and len(text) <= 120):
        return "title"
    if y <= slide_h * 0.58 and len(lines) <= 2 and len(text) <= 180:
        return "subtitle"
    if len(text) <= 40 and h <= 0.5:
        return "caption"
    return "body"


def parse_shape(sp_xml, theme_map, slide_size):
    geom = extract_xfrm(sp_xml)
    if not geom:
        return None

    texts = [t.strip() for t in re.findall(r"<a:t>(.*?)</a:t>", sp_xml) if t.strip()]
    preview = " | ".join(texts[:6])
    fonts = re.findall(r'<a:latin\s+typeface="([^"]+)"', sp_xml)
    sizes = [round(int(v) / 100, 1) for v in re.findall(r'\bsz="(\d+)"', sp_xml)]

    fill_match = re.search(r'<a:solidFill>(.*?)</a:solidFill>', sp_xml, re.S)
    line_match = re.search(r'<a:ln\b[^>]*>(.*?)</a:ln>', sp_xml, re.S)

    parsed = {
        "kind": "text-shape" if texts else "shape",
        "bbox": geom,
        "fillColor": resolve_color(fill_match.group(1), theme_map) if fill_match else None,
        "lineColor": resolve_color(line_match.group(1), theme_map) if line_match else None,
        "text": preview or None,
        "textLines": texts[:12],
        "fontFace": fonts[0] if fonts else None,
        "fontSizesPt": sizes[:8],
    }
    if texts:
        parsed["roleHint"] = infer_text_role(parsed, slide_size)
    return parsed


def parse_pic(pic_xml, rel_map):
    geom = extract_xfrm(pic_xml)
    if not geom:
        return None
    embed = re.search(r'r:embed="([^"]+)"', pic_xml)
    rel_id = embed.group(1) if embed else None
    return {
        "kind": "image",
        "bbox": geom,
        "relId": rel_id,
        "target": rel_map.get(rel_id),
    }


def build_rel_map(zf, slide_number):
    rel_path = f"ppt/slides/_rels/slide{slide_number}.xml.rels"
    rel_map = {}
    if rel_path not in zf.namelist():
        return rel_map
    xml = zf.read(rel_path).decode("utf-8", errors="ignore")
    for rel_id, target in re.findall(r'Id="([^"]+)".*?Target="([^"]+)"', xml):
        rel_map[rel_id] = target
    return rel_map


def build_slot_summary(elements):
    roles = Counter(elem.get("roleHint") for elem in elements if elem.get("roleHint"))
    return dict(roles)


def parse_slide(zf, slide_file, theme_map, slide_size):
    slide_number = int(re.search(r"slide(\d+)\.xml", slide_file).group(1))
    xml = zf.read(slide_file).decode("utf-8", errors="ignore")
    rel_map = build_rel_map(zf, slide_number)

    texts = [t.strip() for t in re.findall(r"<a:t>(.*?)</a:t>", xml) if t.strip()]
    elements = []

    for sp_xml in re.findall(r'<p:sp\b.*?</p:sp>', xml, re.S):
        parsed = parse_shape(sp_xml, theme_map, slide_size)
        if parsed:
            elements.append(parsed)

    for pic_xml in re.findall(r'<p:pic\b.*?</p:pic>', xml, re.S):
        parsed = parse_pic(pic_xml, rel_map)
        if parsed:
            elements.append(parsed)

    preview = " | ".join(texts[:8])
    use_case = classify_use_case(texts, len(texts), sum(1 for e in elements if e["kind"] == "image"), len(elements))
    layout_family = infer_layout_family(elements, preview)
    layout_score = score_layout_candidate(use_case, preview, elements)

    return {
        "slideNumber": slide_number,
        "file": slide_file,
        "preview": preview,
        "textCount": len(texts),
        "elementCount": len(elements),
        "imageCount": sum(1 for e in elements if e["kind"] == "image"),
        "suggestedUseCase": use_case,
        "layoutFamily": layout_family,
        "layoutScore": layout_score,
        "slotSummary": build_slot_summary(elements),
        "texts": texts[:20],
        "elements": elements,
    }


def build_bank(pptx_paths):
    bank = {
        "referenceCount": len(pptx_paths),
        "references": [],
        "slidePatterns": [],
        "useCaseCounts": {},
        "layoutFamilyCounts": {},
        "recommendedExemplars": {},
    }

    use_case_counter = Counter()
    layout_family_counter = Counter()

    for pptx_path in pptx_paths:
        with zipfile.ZipFile(pptx_path) as zf:
            theme_map = build_theme_map(zf)
            slide_size = extract_slide_size(zf)
            slide_files = sorted(
                [name for name in zf.namelist() if re.match(r"ppt/slides/slide\d+\.xml$", name)],
                key=lambda n: int(re.search(r"slide(\d+)\.xml", n).group(1)),
            )

            bank["references"].append({
                "file": pptx_path.name,
                "path": str(pptx_path),
                "slideCount": len(slide_files),
                "slideSize": slide_size,
            })

            for slide_file in slide_files:
                slide = parse_slide(zf, slide_file, theme_map, slide_size)
                use_case_counter[slide["suggestedUseCase"]] += 1
                layout_family_counter[slide["layoutFamily"]] += 1
                bank["slidePatterns"].append({
                    "sourceFile": pptx_path.name,
                    "sourcePath": str(pptx_path),
                    "sourceId": f"{pptx_path.name}#slide{slide['slideNumber']}",
                    "slideSize": slide_size,
                    **slide,
                })

    bank["useCaseCounts"] = dict(use_case_counter.most_common())
    bank["layoutFamilyCounts"] = dict(layout_family_counter.most_common())
    bank["recommendedExemplars"] = build_exemplars(bank["slidePatterns"])
    return bank


def build_exemplars(slides):
    grouped = {}
    for slide in slides:
        grouped.setdefault(slide["suggestedUseCase"], []).append(slide)

    exemplars = {}
    for use_case, items in grouped.items():
        ranked = sorted(
            items,
            key=lambda item: (
                -item["layoutScore"],
                abs(item["elementCount"] - 6),
                item["sourceFile"],
                item["slideNumber"],
            ),
        )
        exemplars[use_case] = [
            {
                "sourceId": item["sourceId"],
                "sourceFile": item["sourceFile"],
                "slideNumber": item["slideNumber"],
                "preview": item["preview"],
                "layoutFamily": item["layoutFamily"],
                "layoutScore": item["layoutScore"],
                "elementCount": item["elementCount"],
                "slotSummary": item.get("slotSummary", {}),
            }
            for item in ranked[:3]
        ]
    return exemplars


def to_markdown(bank):
    lines = [
        "# Slide Pattern Bank",
        "",
        f"- Reference decks: {bank['referenceCount']}",
        "",
        "## Use Case Counts",
        "",
        "| Use Case | Count |",
        "|----------|-------|",
    ]

    for use_case, count in bank["useCaseCounts"].items():
        lines.append(f"| {use_case} | {count} |")

    lines.extend([
        "",
        "## Recommended Exemplars",
        "",
    ])

    for use_case, items in bank["recommendedExemplars"].items():
        lines.append(f"### {use_case}")
        lines.append("")
        for item in items:
            preview = item["preview"].replace("|", "\\|")
            lines.append(
                f"- score {item['layoutScore']}: {item['sourceFile']} / slide {item['slideNumber']} / "
                f"{item['layoutFamily']} / elements={item['elementCount']} / slots={item.get('slotSummary', {})} / {preview}"
            )
        lines.append("")

    lines.extend([
        "## Slide Patterns",
        "",
        "| Source | Slide | Use Case | Layout | Elements | Preview |",
        "|--------|-------|----------|--------|----------|---------|",
    ])

    for slide in bank["slidePatterns"]:
        preview = slide["preview"].replace("|", "\\|")
        lines.append(
            f"| {slide['sourceFile']} | {slide['slideNumber']} | {slide['suggestedUseCase']} | "
            f"{slide['layoutFamily']} | {slide['elementCount']} | {preview} |"
        )

    lines.extend([
        "",
        "> 運用方法: まず近い exemplar slide を選び、その slidePattern の bbox / text density / image placement を保ったまま差し替える。",
    ])
    return "\n".join(lines)


def main():
    parser = argparse.ArgumentParser(description="複数PPTXから slide pattern bank を生成")
    parser.add_argument("input_pptx", nargs="+", help="参照PPTXを1つ以上指定")
    parser.add_argument("--company", required=True)
    parser.add_argument("--stdout", action="store_true")
    args = parser.parse_args()

    pptx_paths = [Path(p).resolve() for p in args.input_pptx]
    missing = [str(p) for p in pptx_paths if not p.exists()]
    if missing:
        print(f"[ERROR] ファイルが見つかりません: {', '.join(missing)}", file=sys.stderr)
        sys.exit(1)

    bank = build_bank(pptx_paths)
    if args.stdout:
        print(json.dumps(bank, ensure_ascii=False, indent=2))
        return

    out_dir = Path("references") / args.company
    out_dir.mkdir(parents=True, exist_ok=True)

    json_path = out_dir / "slide-pattern-bank.json"
    json_path.write_text(json.dumps(bank, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"  ✓ Slide pattern bank 保存: {json_path}", file=sys.stderr)

    md_path = out_dir / "slide-pattern-bank.md"
    md_path.write_text(to_markdown(bank) + "\n", encoding="utf-8")
    print(f"  ✓ Slide pattern bank サマリー保存: {md_path}", file=sys.stderr)

    print(to_markdown(bank))


if __name__ == "__main__":
    main()
