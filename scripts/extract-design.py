#!/usr/bin/env python3
"""
extract-design.py

PPTX から company skill 用のデザイン仕様を抽出して
design.json / design-summary.md に保存する。

使い方:
  python3 scripts/extract-design.py <input.pptx> --company <name>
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


def is_numeric_text(value):
    return bool(value) and bool(re.fullmatch(r"[\d./-]+", value.strip()))


# ─── テーマカラーマップを構築 ────────────────────────────────────

def build_theme_map(zf):
    """theme1.xml から schemeClr名 → hex の辞書を返す"""
    theme_map = {}
    for candidate in ("ppt/theme/theme1.xml", "ppt/theme/theme2.xml"):
        if candidate not in zf.namelist():
            continue
        xml = zf.read(candidate).decode("utf-8", errors="ignore")
        for tag in ["dk1", "lt1", "dk2", "lt2",
                    "accent1", "accent2", "accent3",
                    "accent4", "accent5", "accent6"]:
            m = re.search(
                rf'<a:{tag}[^>]*>.*?(?:<a:srgbClr val="([0-9A-Fa-f]{{6}})"|<a:sysClr[^>]+lastClr="([0-9A-Fa-f]{{6}})")',
                xml, re.S
            )
            if m:
                theme_map[tag] = (m.group(1) or m.group(2)).upper()
        break
    return theme_map


# ─── 色の解決 ────────────────────────────────────────────────────

def resolve_color(xml_fragment, theme_map):
    """XML フラグメントから色を解決して hex を返す"""
    m = re.search(r'<a:srgbClr\s+val="([0-9A-Fa-f]{6})"', xml_fragment)
    if m:
        return m.group(1).upper()
    m = re.search(r'<a:schemeClr\s+val="([^"]+)"', xml_fragment)
    if m:
        scheme = m.group(1)
        if scheme in theme_map:
            return theme_map[scheme]
    return None


# ─── 1スライドを解析 ─────────────────────────────────────────────

def parse_slide(slide_xml, theme_map, slide_size):
    W, H = slide_size
    elements = []
    colors_found = []
    fonts_found = []
    sizes_found = []

    # shape 解析
    for sp_match in re.finditer(r'<p:sp\b.*?</p:sp>', slide_xml, re.S):
        sp_xml = sp_match.group(0)
        elem = parse_shape(sp_xml, theme_map, W, H)
        if elem:
            elements.append(elem)
            if elem.get("fillColor"):
                colors_found.append(elem["fillColor"])
            if elem.get("font"):
                fonts_found.append(elem["font"])
            sizes_found.extend(elem.get("fontSizes", []))

    # pic（画像）解析
    for pic_match in re.finditer(r'<p:pic\b.*?</p:pic>', slide_xml, re.S):
        pic_xml = pic_match.group(0)
        elem = parse_pic(pic_xml, W, H)
        if elem:
            elements.append(elem)

    # テキストランのフォント情報も収集
    for rpr_xml in re.findall(r'<a:rPr\b[^>]*/?>|<a:rPr\b.*?</a:rPr>', slide_xml, re.S):
        sz_m = re.search(r'\bsz="(\d+)"', rpr_xml)
        if sz_m:
            sizes_found.append(int(sz_m.group(1)))
        lat_m = re.search(r'<a:latin\s+typeface="([^"]+)"', rpr_xml)
        if lat_m:
            fonts_found.append(lat_m.group(1))

    return {
        "elements": elements,
        "colors": colors_found,
        "fonts": fonts_found,
        "fontSizes": sizes_found,
    }


def infer_shape_role(text_preview, texts, pos, sizes, slide_size):
    slide_h = slide_size[1] / EMU_PER_INCH
    slide_w = slide_size[0] / EMU_PER_INCH
    max_size = round(max(sizes) / 100, 1) if sizes else 0
    text = (text_preview or "").strip()

    if text and pos["y"] >= round(slide_h * 0.88, 3) and pos["x"] >= round(slide_w * 0.82, 3) and is_numeric_text(text):
        return "page-number"
    if text and pos["y"] <= round(slide_h * 0.16, 3) and pos["h"] <= 0.7 and len(text) <= 24:
        return "brand-mark"
    if pos["y"] <= 0.7 and pos["h"] <= 0.5 and pos["w"] >= slide_w * 0.65:
        return "header-band"
    if pos["y"] >= round(slide_h * 0.9, 3) and pos["h"] <= 0.35 and pos["w"] <= 0.5:
        return "footer-mark"
    if pos["y"] <= 0.6 and max_size >= 24:
        return "title"
    if text and len(texts) <= 2 and pos["y"] <= slide_h * 0.55:
        return "subtitle"
    return "body-or-shape"


def parse_shape(sp_xml, theme_map, W, H):
    pos = extract_xfrm(sp_xml, W, H)
    if not pos:
        return None

    fill_color = None
    solid_fill = re.search(r'<a:solidFill>(.*?)</a:solidFill>', sp_xml, re.S)
    if solid_fill:
        fill_color = resolve_color(solid_fill.group(1), theme_map)

    texts = re.findall(r'<a:t>([^<]*)</a:t>', sp_xml)
    text_preview = " ".join(t.strip() for t in texts if t.strip())[:80]

    fonts = re.findall(r'<a:latin\s+typeface="([^"]+)"', sp_xml)
    sizes = [int(m) for m in re.findall(r'\bsz="(\d+)"', sp_xml)]

    pos = {
        "x": pos["x"], "y": pos["y"],
        "w": pos["w"], "h": pos["h"],
    }
    return {
        "type": "shape",
        "x": pos["x"], "y": pos["y"],
        "w": pos["w"], "h": pos["h"],
        "fillColor": fill_color,
        "text": text_preview or None,
        "font": fonts[0] if fonts else None,
        "fontSizes": sizes,
        "roleHint": infer_shape_role(text_preview, texts, pos, sizes, (W, H)),
    }


def parse_pic(pic_xml, W, H):
    pos = extract_xfrm(pic_xml, W, H)
    if not pos:
        return None
    return {
        "type": "image",
        "x": pos["x"], "y": pos["y"],
        "w": pos["w"], "h": pos["h"],
    }


def extract_xfrm(xml, W, H):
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


# ─── メイン解析 ──────────────────────────────────────────────────

def analyze_pptx(pptx_path):
    result = {
        "source": str(pptx_path),
        "slideSize": {},
        "themeColors": {},
        "topColors": [],
        "topFonts": [],
        "topFontSizes": [],
        "commonElements": [],
        "fontRecommendations": {},
        "placementRules": {},
        "fixedElements": [],
        "slides": [],
    }

    with zipfile.ZipFile(pptx_path) as zf:
        names = zf.namelist()

        # スライドサイズ
        prs_xml = zf.read("ppt/presentation.xml").decode("utf-8", errors="ignore")
        sz_m = re.search(r'<p:sldSz\s+cx="(\d+)"\s+cy="(\d+)"', prs_xml)
        if sz_m:
            cx, cy = int(sz_m.group(1)), int(sz_m.group(2))
            result["slideSize"] = {
                "cx_emu": cx, "cy_emu": cy,
                "w_inch": inches(cx), "h_inch": inches(cy),
            }
            slide_size = (cx, cy)
        else:
            slide_size = (9144000, 5143500)

        # テーマカラーマップ
        theme_map = build_theme_map(zf)
        result["themeColors"] = theme_map

        # スライドファイル一覧
        slide_files = sorted(
            [n for n in names if re.match(r"ppt/slides/slide\d+\.xml$", n)],
            key=lambda n: int(re.search(r"(\d+)", n).group(1))
        )

        all_colors = Counter()
        all_fonts = Counter()
        all_sizes = Counter()
        shape_sig_count = Counter()
        shape_sig_details = {}
        fixed_role_counter = Counter()
        fixed_role_boxes = {}

        for slide_file in slide_files:
            slide_xml = zf.read(slide_file).decode("utf-8", errors="ignore")
            idx = int(re.search(r"(\d+)", slide_file).group(1))
            parsed = parse_slide(slide_xml, theme_map, slide_size)

            for c in parsed["colors"]:
                all_colors[c] += 1
            for f in parsed["fonts"]:
                all_fonts[f] += 1
            for s in parsed["fontSizes"]:
                all_sizes[s] += 1

            seen_sigs = set()
            seen_fixed_roles = set()
            for elem in parsed["elements"]:
                if elem["type"] != "shape" or not elem.get("fillColor"):
                    continue
                sig = (elem["fillColor"], round(elem["w"], 1), round(elem["h"], 1))
                if sig not in seen_sigs:
                    shape_sig_count[sig] += 1
                    shape_sig_details[sig] = elem
                    seen_sigs.add(sig)
                role = elem.get("roleHint")
                if role in {"brand-mark", "page-number", "header-band", "footer-mark"} and role not in seen_fixed_roles:
                    fixed_role_counter[role] += 1
                    fixed_role_boxes.setdefault(role, []).append(elem)
                    seen_fixed_roles.add(role)

            result["slides"].append({
                "index": idx,
                "file": slide_file,
                "elementCount": len(parsed["elements"]),
                "colors": list(dict(Counter(parsed["colors"]).most_common(5)).keys()),
                "fontSizes": sorted(set(parsed["fontSizes"]), reverse=True)[:6],
            })

        # 全体集計
        result["topColors"] = [
            {"color": c, "count": n}
            for c, n in all_colors.most_common(10)
        ]
        result["topFonts"] = [
            {"font": f, "count": n}
            for f, n in all_fonts.most_common(5)
        ]
        result["topFontSizes"] = [
            {"sz_raw": s, "pt": round(s / 100, 1), "count": n}
            for s, n in all_sizes.most_common(12)
        ]
        result["fontRecommendations"] = infer_font_recommendations(all_fonts, all_sizes)

        # 共通要素（50%以上のスライドに存在）
        total_slides = len(slide_files)
        threshold = max(2, total_slides * 0.5)
        common = []
        for sig, count in shape_sig_count.most_common(20):
            if count < threshold:
                continue
            elem = shape_sig_details[sig]
            common.append({
                "fillColor": sig[0],
                "w_inch": sig[1],
                "h_inch": sig[2],
                "x_inch": elem.get("x"),
                "y_inch": elem.get("y"),
                "appearsOnSlides": count,
                "totalSlides": total_slides,
                "coverage": f"{round(count/total_slides*100)}%",
            })
        result["commonElements"] = common
        result["placementRules"] = build_placement_rules(fixed_role_boxes, total_slides)
        result["fixedElements"] = build_fixed_elements(fixed_role_boxes, fixed_role_counter, total_slides)

    return result


def infer_font_recommendations(all_fonts, all_sizes):
    top_fonts = [font for font, _ in all_fonts.most_common(5)]
    header = top_fonts[0] if top_fonts else "Calibri"
    body = next((font for font in top_fonts if "bold" not in font.lower() and font != header), None)
    if not body:
        body = top_fonts[1] if len(top_fonts) > 1 else header
    return {
        "header": header,
        "body": body,
        "topFonts": top_fonts,
    }


def average_box(elements):
    if not elements:
        return None
    total = {"x": 0, "y": 0, "w": 0, "h": 0}
    for elem in elements:
        total["x"] += elem.get("x", 0)
        total["y"] += elem.get("y", 0)
        total["w"] += elem.get("w", 0)
        total["h"] += elem.get("h", 0)
    count = len(elements)
    return {
        "x": round(total["x"] / count, 3),
        "y": round(total["y"] / count, 3),
        "w": round(total["w"] / count, 3),
        "h": round(total["h"] / count, 3),
    }


def build_placement_rules(fixed_role_boxes, total_slides):
    placement = {}
    for role, elements in fixed_role_boxes.items():
        if not elements:
            continue
        placement[role] = {
            "bbox": average_box(elements),
            "coverage": f"{round(len(elements) / max(1, total_slides) * 100)}%",
            "sampleText": next((elem.get("text") for elem in elements if elem.get("text")), None),
        }
    return placement


def build_fixed_elements(fixed_role_boxes, fixed_role_counter, total_slides):
    fixed = []
    for role, count in fixed_role_counter.most_common():
        elements = fixed_role_boxes.get(role) or []
        if count < max(2, total_slides * 0.35):
            continue
        sample = elements[0]
        fixed.append({
            "role": role,
            "coverage": f"{round(count / max(1, total_slides) * 100)}%",
            "bbox": average_box(elements),
            "fillColor": sample.get("fillColor"),
            "text": sample.get("text"),
        })
    return fixed


# ─── Markdown 出力（SKILL.md 埋め込み用） ──────────────────────────

def to_markdown(d):
    lines = []

    sz = d.get("slideSize", {})
    if sz:
        lines.append(f"**スライドサイズ**: {sz.get('w_inch','')}\" × {sz.get('h_inch','')}\"  （{sz.get('cx_emu','')} × {sz.get('cy_emu','')} EMU）")
        lines.append("")

    tc = d.get("themeColors", {})
    if tc:
        lines.append("### テーマカラーマップ（schemeClr → 実 HEX 値）")
        lines.append("")
        lines.append("| schemeClr | HEX | 役割 |")
        lines.append("|-----------|-----|------|")
        role_map = {
            "dk1": "テキスト（黒）", "lt1": "背景（白）",
            "dk2": "プライマリダーク", "lt2": "セカンダリ（薄背景）",
            "accent1": "アクセント1（メイン）", "accent2": "アクセント2",
            "accent3": "アクセント3", "accent4": "アクセント4",
            "accent5": "アクセント5", "accent6": "アクセント6",
        }
        for k, v in tc.items():
            lines.append(f"| `{k}` | `{v}` | {role_map.get(k, '')} |")
        lines.append("")

    colors = d.get("topColors", [])
    if colors:
        lines.append("### 実際によく使われている色")
        lines.append("")
        lines.append("company skill で色ルールを決めるときの参考値。")
        lines.append("")
        lines.append("| HEX | 出現回数 |")
        lines.append("|-----|---------|")
        for c in colors:
            lines.append(f"| `{c['color']}` | {c['count']} |")
        lines.append("")
        lines.append("> 推奨: まず theme color を優先し、ここに出てくる色は実運用で使われている補助色として扱う。")
        lines.append("")

    fonts = d.get("topFonts", [])
    if fonts:
        lines.append("### フォント（出現頻度順）")
        lines.append("")
        for f in fonts:
            lines.append(f"- `{f['font']}` （{f['count']} 件）")
        lines.append("")

    font_rec = d.get("fontRecommendations", {})
    if font_rec:
        lines.append("### 推奨フォントルール")
        lines.append("")
        lines.append(f"- Header: `{font_rec.get('header', 'Calibri')}`")
        lines.append(f"- Body: `{font_rec.get('body', 'Calibri')}`")
        lines.append("")

    sizes = d.get("topFontSizes", [])
    if sizes:
        lines.append("### フォントサイズ（出現頻度順）")
        lines.append("")
        lines.append("どのサイズ帯が多いかを把握し、見出し・本文・注釈の基準を作るための参考値。")
        lines.append("")
        lines.append("| pt | XML sz 値 | 出現回数 |")
        lines.append("|----|----------|---------|")
        for s in sizes:
            lines.append(f"| {s['pt']}pt | `{s['sz_raw']}` | {s['count']} |")
        lines.append("")

    common = d.get("commonElements", [])
    if common:
        lines.append("### 共通要素（全スライドの 50%以上に存在）")
        lines.append("")

    fixed = d.get("fixedElements", [])
    if fixed:
        lines.append("### 固定要素（意味付き）")
        lines.append("")
        lines.append("| Role | 色 | 代表位置 | 存在率 |")
        lines.append("|------|----|----------|--------|")
        for item in fixed:
            bbox = item.get("bbox") or {}
            lines.append(
                f"| `{item['role']}` | `{item.get('fillColor') or '-'}` | "
                f"({bbox.get('x', '-')}, {bbox.get('y', '-')}, {bbox.get('w', '-')}, {bbox.get('h', '-')}) | "
                f"{item['coverage']} |"
            )
        lines.append("")

    placements = d.get("placementRules", {})
    if placements:
        lines.append("### 配置ルール")
        lines.append("")
        for role, item in placements.items():
            bbox = item.get("bbox") or {}
            lines.append(f"- `{role}`: ({bbox.get('x', '-')}, {bbox.get('y', '-')}, {bbox.get('w', '-')}, {bbox.get('h', '-')}) / {item.get('coverage', '-')}")
        lines.append("")
        lines.append("ヘッダー、ロゴ、フッターなど“その会社らしさ”の骨格になりやすい要素。")
        lines.append("company skill では、まずこれらの recurring element を再現する。")
        lines.append("")
        lines.append("| 色 | 幅(inch) | 高(inch) | X(inch) | Y(inch) | 存在率 |")
        lines.append("|----|---------|---------|---------|---------|--------|")
        for e in common:
            lines.append(
                f"| `{e['fillColor']}` | {e['w_inch']} | {e['h_inch']} "
                f"| {e.get('x_inch', '-')} | {e.get('y_inch', '-')} | {e['coverage']} |"
            )
        lines.append("")

    return "\n".join(lines)


# ─── エントリポイント ─────────────────────────────────────────────

def main():
    parser = argparse.ArgumentParser(description="PPTX デザイン仕様を抽出")
    parser.add_argument("input_pptx", help="解析対象の PPTX ファイル")
    parser.add_argument("--company", required=True, help="会社名（references/{company}/ に保存）")
    parser.add_argument("--stdout", action="store_true", help="JSON を stdout のみ出力")
    args = parser.parse_args()

    pptx_path = Path(args.input_pptx).resolve()
    if not pptx_path.exists():
        print(f"[ERROR] ファイルが見つかりません: {pptx_path}", file=sys.stderr)
        sys.exit(1)

    print(f"  解析中: {pptx_path.name}", file=sys.stderr)
    data = analyze_pptx(pptx_path)

    if args.stdout:
        print(json.dumps(data, ensure_ascii=False, indent=2))
        return

    # references/{company}/ に保存
    pptx_parent = pptx_path.parent
    if pptx_parent.name == args.company:
        layouts_dir = pptx_parent
    else:
        layouts_dir = Path("references") / args.company
    layouts_dir.mkdir(parents=True, exist_ok=True)

    json_path = layouts_dir / "design.json"
    json_path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"  ✓ デザイン仕様保存: {json_path}", file=sys.stderr)

    md_path = layouts_dir / "design-summary.md"
    md_path.write_text(to_markdown(data), encoding="utf-8")
    print(f"  ✓ Markdown サマリー保存: {md_path}", file=sys.stderr)

    # stdout に Markdown を出力（init-company-skill.js が読み取る）
    print(to_markdown(data))


if __name__ == "__main__":
    main()
