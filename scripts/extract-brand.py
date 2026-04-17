#!/usr/bin/env python3
"""
extract-brand.py  --  参照フォルダから brand.json を生成

config.json / design.json / fixed-slides-index.json を読み込み、
スライド作成時に必要な情報だけをまとめた brand.json を出力する。

Usage:
    python3 scripts/extract-brand.py --company <name>

Output:
    references/<company>/brand.json
"""

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def main():
    parser = argparse.ArgumentParser(description="参照フォルダから brand.json を生成")
    parser.add_argument("--company", required=True, help="会社名")
    args = parser.parse_args()

    company = args.company
    tmpl_dir = ROOT / "references" / company

    config_path = tmpl_dir / "config.json"
    design_path = tmpl_dir / "design.json"
    index_path  = tmpl_dir / "fixed-slides-index.json"

    if not config_path.exists():
        print(f"[ERROR] config.json が見つかりません: {config_path}", file=sys.stderr)
        print("  先に: node workflow.js analyze <pptx> --company <name>", file=sys.stderr)
        sys.exit(1)

    config = json.loads(config_path.read_text(encoding="utf-8"))
    design = json.loads(design_path.read_text(encoding="utf-8")) if design_path.exists() else {}
    index  = json.loads(index_path.read_text(encoding="utf-8")) if index_path.exists() else {}

    # ── スライドサイズ ──
    slide_size = design.get("slideSize", {})
    size = {
        "w_inch": slide_size.get("w_inch", 10.0),
        "h_inch": slide_size.get("h_inch", 5.625),
    }

    # ── カラー ──
    # config.colors はテーマカラー自動抽出値（参考値）
    # topColors からより実態に近い使用頻度上位色を補足として付与
    theme_colors = config.get("colors", {})
    top_colors_raw = design.get("topColors", [])
    # 白・黒を除いた上位色 → primary候補
    filtered = [c["color"] for c in top_colors_raw if c["color"] not in ("FFFFFF", "000000", "FEFEFE")]
    primary_actual  = filtered[0] if len(filtered) > 0 else theme_colors.get("primary", "")
    primary_dark    = filtered[1] if len(filtered) > 1 else theme_colors.get("primaryDark", "")

    colors = {
        "primary":     primary_actual,
        "primaryDark": primary_dark,
        "accent":      theme_colors.get("accent", ""),
        "text":        theme_colors.get("text", "000000"),
        "textLight":   theme_colors.get("textLight", "FFFFFF"),
        "bg":          theme_colors.get("bg", "FFFFFF"),
        # 上位使用色（参考。スライド作成時に必要なら使う）
        "topUsed": [c["color"] for c in top_colors_raw[:8]],
    }

    # ── フォント ──
    fonts_cfg = config.get("fonts", {})
    top_fonts = design.get("topFonts", [])
    fonts = {
        "header": fonts_cfg.get("header") or (top_fonts[0]["font"] if top_fonts else ""),
        "body":   fonts_cfg.get("body")   or (top_fonts[1]["font"] if len(top_fonts) > 1 else ""),
    }

    # ── フォントサイズ（出現頻度順 → 役割推定） ──
    top_sizes = [s["pt"] for s in design.get("topFontSizes", [])]
    # 出現頻度 1位→body、2位→heading、3位→subheading、最大値→title
    font_sizes = {}
    if top_sizes:
        sorted_desc = sorted(top_sizes, reverse=True)
        font_sizes["title"]    = sorted_desc[0] if sorted_desc else 28.0
        font_sizes["heading"]  = sorted_desc[1] if len(sorted_desc) > 1 else 24.0
        font_sizes["subheading"] = top_sizes[0]  # 出現頻度1位
        font_sizes["body"]     = top_sizes[1] if len(top_sizes) > 1 else 16.0
        font_sizes["caption"]  = min(top_sizes) if top_sizes else 11.0

    # ── 固定要素の位置 ──
    fixed_elements_raw = design.get("fixedElements", [])
    fixed_elements = {}
    for fe in fixed_elements_raw:
        role = fe.get("role", "")
        if role:
            fixed_elements[role] = {
                "bbox":  fe.get("bbox", {}),
                "color": fe.get("fillColor", ""),
                "text":  fe.get("text", ""),
            }

    # ── 固定スライドの参照 ──
    fixed_slides = {}
    for key, info in index.items():
        fixed_slides[key] = {
            "xmlFile":  info.get("xmlFile", ""),
            "relsFile": info.get("relsFile", ""),
            "useCase":  info.get("useCase", ""),
        }

    # ── brand.json を組み立て ──
    brand = {
        "company":      company,
        "slideSize":    size,
        "colors":       colors,
        "fonts":        fonts,
        "fontSizes":    font_sizes,
        "fixedElements": fixed_elements,
        "fixedSlides":  fixed_slides,
        "inputArchive": {
            "pastPptxDir": f"references/{company}/past-pptx",
            "referencesDir": f"references/{company}/references",
        },
        "reproductionRules": {
            "cover": {
                "mode": "exact-layout-reuse",
                "source": fixed_slides.get("title", {}).get("xmlFile", ""),
                "instruction": "表紙は参照PPTXのレイアウトと装飾を完全再現し、差し替えるのは案件ごとのテキストのみ。",
            },
            "contentHeader": {
                "mode": "exact-header-reuse",
                "source": fixed_slides.get("content-tpl", {}).get("xmlFile", ""),
                "instruction": "各コンテンツスライドの上部ヘッダー帯は参照PPTXから完全再現し、ロゴ・ブランド表記・ページ番号・帯の装飾は壊さない。",
            },
            "bodyText": {
                "mode": "generate-per-slide-requirement",
                "instruction": "本文テキストは各スライドの要件に合わせて都度作成し、ヘッダー帯より下のコンテンツエリアだけを編集・生成する。",
            },
        },
        "referencePptx": f"references/{company}/reference.pptx",
    }

    out_path = tmpl_dir / "brand.json"
    out_path.write_text(json.dumps(brand, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    print(f"✓ brand.json を保存: {out_path.relative_to(ROOT)}")
    print(f"\n  スライドサイズ: {size['w_inch']}\" × {size['h_inch']}\"")
    print(f"  プライマリカラー: #{colors['primary']}")
    print(f"  ヘッダーフォント: {fonts['header']}")
    print(f"  ボディフォント:   {fonts['body']}")
    if fixed_slides:
        print(f"\n  固定スライド参照:")
        for k, v in fixed_slides.items():
            print(f"    {k:16s} → {v['xmlFile']}")


if __name__ == "__main__":
    main()
