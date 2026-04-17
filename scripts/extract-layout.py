#!/usr/bin/env python3
import argparse
import json
import re
import zipfile
from collections import Counter
from pathlib import Path


DEFAULT_CONFIG = {
    "colors": {
        "primary": "1E3A5F",
        "primaryDark": "14293F",
        "secondary": "D9E2EC",
        "accent": "E67E22",
        "text": "1F2933",
        "textMuted": "6B7280",
        "textLight": "FFFFFF",
        "bg": "FFFFFF",
        "bgLight": "F7FAFC",
    },
    "fonts": {
        "header": "Calibri",
        "body": "Calibri",
    },
}


def extract_theme(pptx_path: Path):
    config = {
        "name": pptx_path.stem,
        "author": pptx_path.stem,
        "colors": dict(DEFAULT_CONFIG["colors"]),
        "fonts": dict(DEFAULT_CONFIG["fonts"]),
        "logo": None,
        "_meta": {"source": "auto-extracted", "raw_theme_colors": {}},
    }

    with zipfile.ZipFile(pptx_path) as zf:
        theme_xml = None
        for candidate in ("ppt/theme/theme1.xml", "ppt/theme/theme2.xml"):
            if candidate in zf.namelist():
                theme_xml = zf.read(candidate).decode("utf-8", errors="ignore")
                break

        if theme_xml:
            colors = {}
            for key in ["dk1", "lt1", "dk2", "lt2", "accent1", "accent2", "accent3", "accent4", "accent5", "accent6"]:
                match = re.search(rf"<a:{key}>.*?(?:lastClr|val)=\"([0-9A-Fa-f]{{6}})\"", theme_xml, re.S)
                if match:
                    colors[key] = match.group(1).upper()

            if colors:
                config["_meta"]["raw_theme_colors"] = colors
                config["colors"]["primary"] = colors.get("accent1", config["colors"]["primary"])
                config["colors"]["primaryDark"] = colors.get("dk2", config["colors"]["primaryDark"])
                config["colors"]["secondary"] = colors.get("lt2", config["colors"]["secondary"])
                config["colors"]["accent"] = colors.get("accent2", config["colors"]["accent"])
                config["colors"]["bg"] = colors.get("lt1", config["colors"]["bg"])
                config["colors"]["bgLight"] = colors.get("lt1", config["colors"]["bgLight"])

            major = re.search(r'<a:latin typeface="([^"]+)"', theme_xml)
            minors = re.findall(r'<a:latin typeface="([^"]+)"', theme_xml)
            if major:
                config["fonts"]["header"] = major.group(1)
            if len(minors) > 1:
                config["fonts"]["body"] = minors[1]

        font_candidates = extract_font_usage(zf)
        if font_candidates["header"]:
            config["fonts"]["header"] = font_candidates["header"]
        if font_candidates["body"]:
            config["fonts"]["body"] = font_candidates["body"]
        config["_meta"]["font_candidates"] = font_candidates["topFonts"]

    return config


def extract_font_usage(zf):
    font_counter = Counter()
    weighted_font_counter = Counter()
    bold_counter = Counter()

    slide_files = sorted(
        [name for name in zf.namelist() if re.match(r"ppt/slides/slide\d+\.xml$", name)],
        key=lambda n: int(re.search(r"slide(\d+)\.xml", n).group(1)),
    )

    for slide_file in slide_files:
        xml = zf.read(slide_file).decode("utf-8", errors="ignore")
        for run_xml in re.findall(r"<a:r>(.*?)</a:r>", xml, re.S):
            rpr_match = re.search(r"<a:rPr\b([^>]*)/?>", run_xml, re.S)
            latin_match = re.search(r'<a:latin\s+typeface="([^"]+)"', run_xml)
            if not latin_match:
                continue
            font = latin_match.group(1).strip()
            if not font:
                continue

            attrs = rpr_match.group(1) if rpr_match else ""
            size_match = re.search(r'\bsz="(\d+)"', attrs)
            size = int(size_match.group(1)) if size_match else 1800
            weight = max(1, round(size / 100))

            font_counter[font] += 1
            weighted_font_counter[font] += weight
            if 'b="1"' in attrs or size >= 2400:
                bold_counter[font] += weight

    header = None
    body = None
    if bold_counter:
        header = bold_counter.most_common(1)[0][0]
    elif weighted_font_counter:
        header = weighted_font_counter.most_common(1)[0][0]

    non_bold_fonts = [
        font for font, _ in weighted_font_counter.most_common()
        if "bold" not in font.lower() and font != header
    ]
    if non_bold_fonts:
        body = non_bold_fonts[0]
    elif weighted_font_counter:
        body = next((font for font, _ in weighted_font_counter.most_common() if font != header), header)
    elif font_counter:
        body = font_counter.most_common(1)[0][0]

    top_fonts = [
        {"font": font, "count": count, "weightedCount": weighted_font_counter.get(font, count)}
        for font, count in font_counter.most_common(8)
    ]
    return {
        "header": header,
        "body": body,
        "topFonts": top_fonts,
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("input_pptx")
    parser.add_argument("--company", required=True)
    args = parser.parse_args()

    pptx_path = Path(args.input_pptx).resolve()
    output_dir = pptx_path.parent.parent / args.company if pptx_path.parent.name == "references" else Path("references") / args.company
    output_dir.mkdir(parents=True, exist_ok=True)

    config = extract_theme(pptx_path)
    config["name"] = args.company
    config["author"] = args.company

    # ソースPPTXの絶対パスを保存（init-skill で editing アプローチに使用）
    config["sourcePptx"] = str(pptx_path)

    output_path = output_dir / "config.json"
    output_path.write_text(json.dumps(config, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    print(f"  解析対象: {pptx_path.name}")
    print("  スライドサイズ: 20.00\" × 11.25\"")
    print("")
    print("  検出カラー:")
    for key, value in config["_meta"]["raw_theme_colors"].items():
        print(f"    {key:<10} #{value}")
    print("")
    print(f"  検出フォント: header={config['fonts']['header']}, body={config['fonts']['body']}")
    print("")
    print(f"✓ レイアウト生成: {output_path}")


if __name__ == "__main__":
    main()
