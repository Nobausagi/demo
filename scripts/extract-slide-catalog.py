#!/usr/bin/env python3
"""
extract-slide-catalog.py

PPTX から各スライドのテキストプレビューを抽出し、
company skill 用の slide-catalog.json / slide-catalog.md を生成する。
"""

import argparse
import json
import re
import sys
import zipfile
from pathlib import Path


def extract_catalog(pptx_path: Path):
    catalog = {
        "source": pptx_path.name,
        "slideCount": 0,
        "slides": [],
    }

    with zipfile.ZipFile(pptx_path) as zf:
        slide_files = sorted(
            [name for name in zf.namelist() if re.match(r"ppt/slides/slide\d+\.xml$", name)],
            key=lambda n: int(re.search(r"slide(\d+)\.xml", n).group(1)),
        )

        for name in slide_files:
            xml = zf.read(name).decode("utf-8", errors="ignore")
            texts = [t.strip() for t in re.findall(r"<a:t>(.*?)</a:t>", xml) if t.strip()]
            preview = " | ".join(texts[:8])
            catalog["slides"].append({
                "index": int(re.search(r"slide(\d+)\.xml", name).group(1)),
                "file": name,
                "textCount": len(texts),
                "preview": preview,
            })

    catalog["slideCount"] = len(catalog["slides"])
    return catalog


def to_markdown(catalog):
    lines = [
        f"# Slide Catalog: {catalog['source']}",
        "",
        f"- Slide count: {catalog['slideCount']}",
        "",
        "## Slides",
        "",
        "| # | Preview |",
        "|---|---------|",
    ]
    for slide in catalog["slides"]:
        preview = slide["preview"].replace("|", "\\|")
        lines.append(f"| {slide['index']} | {preview} |")
    lines.append("")
    lines.append("> 使い方: company skill 作成時に、各スライドがどの役割を持つか人がラベル付けしていく。")
    return "\n".join(lines)


def main():
    parser = argparse.ArgumentParser(description="PPTX からスライドカタログを抽出")
    parser.add_argument("input_pptx", help="解析対象の PPTX ファイル")
    parser.add_argument("--company", required=True, help="会社名（references/{company}/ に保存）")
    parser.add_argument("--stdout", action="store_true", help="JSON を stdout のみ出力")
    args = parser.parse_args()

    pptx_path = Path(args.input_pptx).resolve()
    if not pptx_path.exists():
        print(f"[ERROR] ファイルが見つかりません: {pptx_path}", file=sys.stderr)
        sys.exit(1)

    catalog = extract_catalog(pptx_path)
    if args.stdout:
        print(json.dumps(catalog, ensure_ascii=False, indent=2))
        return

    out_dir = Path("references") / args.company
    out_dir.mkdir(parents=True, exist_ok=True)

    json_path = out_dir / "slide-catalog.json"
    json_path.write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"  ✓ スライドカタログ保存: {json_path}", file=sys.stderr)

    md_path = out_dir / "slide-catalog.md"
    md_path.write_text(to_markdown(catalog) + "\n", encoding="utf-8")
    print(f"  ✓ Markdown サマリー保存: {md_path}", file=sys.stderr)

    print(to_markdown(catalog))


if __name__ == "__main__":
    main()
