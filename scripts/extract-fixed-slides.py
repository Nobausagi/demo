#!/usr/bin/env python3
"""
extract-fixed-slides.py  --  参照PPTXから「固定レイアウトスライド」を抽出・保存

2レイヤー戦略の Layer 1 を準備するスクリプト。
  - 表紙: XML をそのままコピー → 再利用時はテキストだけ差し替える
  - コンテンツレイアウト: ヘッダー帯・ロゴが生きている状態のスライド XML を保存 → 本文エリアを差し替えて使う

Usage:
    python3 scripts/extract-fixed-slides.py <reference.pptx> --company <name>

Output:
    references/<company>/fixed-slides/
        title.xml          / title.xml.rels        -- 表紙スライド
        content-tpl.xml    / content-tpl.xml.rels   -- コンテンツレイアウト（ヘッダーのみ残す）
    references/<company>/fixed-slides-index.json     -- 上記のメタ情報
"""

import argparse
import json
import re
import shutil
import sys
import tempfile
import zipfile
from pathlib import Path
from lxml import etree as ET

ROOT = Path(__file__).resolve().parent.parent

# use-case → fixed-slides/ のキー名
USE_CASE_MAP = {
    "title":                "title",
    # コンテンツレイアウトは stats / agenda など密度が高いものから1枚選ぶ
    "stats":                "content-tpl",
    "agenda":               "content-tpl",
}

# コンテンツレイアウト用: ヘッダー再利用しやすい面を優先
CONTENT_TPL_PRIORITY = ["agenda", "cards-or-grid", "compare", "timeline", "stats"]


def main():
    parser = argparse.ArgumentParser(description="参照PPTXから固定レイアウトスライドを抽出")
    parser.add_argument("pptx", help="参照 PPTX ファイルパス")
    parser.add_argument("--company", required=True, help="会社名 (references/<company>/ に保存)")
    args = parser.parse_args()

    pptx_path = Path(args.pptx).resolve()
    company   = args.company
    tmpl_dir  = ROOT / "references" / company
    fixed_dir = tmpl_dir / "fixed-slides"

    if not pptx_path.exists():
        print(f"[ERROR] ファイルが見つかりません: {pptx_path}", file=sys.stderr)
        sys.exit(1)

    pattern_bank_path = tmpl_dir / "slide-pattern-bank.json"
    if not pattern_bank_path.exists():
        print(f"[ERROR] slide-pattern-bank.json が見つかりません: {pattern_bank_path}", file=sys.stderr)
        print("  先に: node workflow.js analyze <pptx> --company <name>  を実行してください", file=sys.stderr)
        sys.exit(1)

    fixed_dir.mkdir(parents=True, exist_ok=True)
    _remove_obsolete_fixed_files(fixed_dir)

    # ── slide-pattern-bank.json から use-case ごとの最良スライドを選ぶ ──
    pattern_bank = json.loads(pattern_bank_path.read_text(encoding="utf-8"))
    # 実際のキー構造: slidePatterns / suggestedUseCase / layoutScore / slideNumber
    patterns = (
        pattern_bank.get("slidePatterns")
        or pattern_bank.get("patterns")
        or []
    )

    # use-case → {slideIndex, score, sourceFile, layoutType}
    best: dict[str, dict] = {}
    content_candidates: list[dict] = []

    for p in patterns:
        uc    = p.get("suggestedUseCase") or p.get("useCase", "")
        score = p.get("layoutScore")    or p.get("score", 0)
        idx   = p.get("slideNumber")      or p.get("slideIndex", 1)   # 1-based
        src   = p.get("sourceFile", "")

        # コンテンツレイアウトはまず専用優先順で決める
        if uc in CONTENT_TPL_PRIORITY:
            content_candidates.append({
                "slideIndex": idx,
                "score": score,
                "sourceFile": src,
                "useCase": uc,
            })
            prev = best.get("content-tpl")
            pri_cur  = CONTENT_TPL_PRIORITY.index(uc)
            pri_prev = CONTENT_TPL_PRIORITY.index(prev["useCase"]) if prev else 999
            if prev is None or pri_cur < pri_prev or (pri_cur == pri_prev and score > prev["score"]):
                best["content-tpl"] = {"slideIndex": idx, "score": score, "sourceFile": src, "useCase": uc}

        # 固定流用枠へのマッピング
        key = USE_CASE_MAP.get(uc)
        if key and key != "content-tpl":
            prev = best.get(key)
            if prev is None or score > prev["score"]:
                best[key] = {"slideIndex": idx, "score": score, "sourceFile": src, "useCase": uc}

    if not best:
        print("[WARN] slide-pattern-bank に有効なパターンが見つかりませんでした。", file=sys.stderr)
        print("       title / section / closing は手動で固定スライドを指定してください。", file=sys.stderr)

    # ── PPTX を unzip してスライド XML を取り出す ──
    index = {}

    with zipfile.ZipFile(pptx_path, "r") as zf:
        all_names = zf.namelist()

        for key, info in best.items():
            slide_num = info["slideIndex"]
            xml_name  = f"ppt/slides/slide{slide_num}.xml"
            rels_name = f"ppt/slides/_rels/slide{slide_num}.xml.rels"

            if xml_name not in all_names:
                print(f"[WARN] {xml_name} が PPTX 内に見つかりません (slide {slide_num} / {key})")
                continue

            dest_xml  = fixed_dir / f"{key}.xml"
            dest_rels = fixed_dir / f"{key}.xml.rels"

            # XML 保存
            dest_xml.write_bytes(zf.read(xml_name))

            # .rels 保存（なければ空ファイル）
            if rels_name in all_names:
                dest_rels.write_bytes(zf.read(rels_name))
            else:
                dest_rels.write_text(
                    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
                    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>\n',
                    encoding="utf-8"
                )

            print(f"  ✓ {key}: slide{slide_num}.xml を {dest_xml.relative_to(ROOT)} に保存")

            index[key] = {
                "slideIndex": slide_num,
                "useCase":    info["useCase"],
                "score":      info["score"],
                "sourceFile": info["sourceFile"],
                "xmlFile":    f"references/{company}/fixed-slides/{key}.xml",
                "relsFile":   f"references/{company}/fixed-slides/{key}.xml.rels",
            }

        # ── content-tpl: ヘッダー帯だけ残してコンテンツ要素をクリア ──
        if "content-tpl" in index:
            _strip_content_area(fixed_dir / "content-tpl.xml")
            if not _content_template_has_header(fixed_dir / "content-tpl.xml") and content_candidates:
                replacement = _pick_better_content_candidate(zf, all_names, content_candidates, index["content-tpl"]["slideIndex"])
                if replacement:
                    slide_num = replacement["slideIndex"]
                    xml_name  = f"ppt/slides/slide{slide_num}.xml"
                    rels_name = f"ppt/slides/_rels/slide{slide_num}.xml.rels"
                    (fixed_dir / "content-tpl.xml").write_bytes(zf.read(xml_name))
                    if rels_name in all_names:
                        (fixed_dir / "content-tpl.xml.rels").write_bytes(zf.read(rels_name))
                    _strip_content_area(fixed_dir / "content-tpl.xml")
                    index["content-tpl"] = {
                        "slideIndex": slide_num,
                        "useCase": replacement["useCase"],
                        "score": replacement["score"],
                        "sourceFile": replacement["sourceFile"],
                        "xmlFile": f"references/{company}/fixed-slides/content-tpl.xml",
                        "relsFile": f"references/{company}/fixed-slides/content-tpl.xml.rels",
                    }
                    print(f"  ✓ content-tpl: slide{slide_num} に切り替え（ヘッダー保持を優先）")
            print(f"  ✓ content-tpl: コンテンツエリアをクリア済み（ヘッダー帯のみ残す）")

        # ── media ファイルの参照マップを保存（pack 時に必要） ──
        media_map = {}
        for key in index:
            rels_path = fixed_dir / f"{key}.xml.rels"
            if rels_path.exists():
                rels_text = rels_path.read_text(encoding="utf-8")
                media_refs = re.findall(r'Target="\.\./media/([^"]+)"', rels_text)
                if media_refs:
                    media_map[key] = media_refs
                    # media ファイルを fixed-slides/media/ にコピー
                    media_dir = fixed_dir / "media"
                    media_dir.mkdir(exist_ok=True)
                    for mref in media_refs:
                        mname = f"ppt/media/{mref}"
                        if mname in all_names:
                            dest_m = media_dir / mref
                            dest_m.write_bytes(zf.read(mname))

    # ── index JSON 保存 ──
    index_path = tmpl_dir / "fixed-slides-index.json"
    index_path.write_text(json.dumps(index, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    print(f"\n✓ fixed-slides-index.json を保存: {index_path.relative_to(ROOT)}")
    print(f"\n固定スライドの内訳:")
    for key, info in index.items():
        print(f"  {key:16s} → slide{info['slideIndex']} ({info['useCase']}, score={info['score']})")

    print(f"\n[次のステップ]")
    print(f"  スライド作成時はこの fixed-slides/ のXMLを土台にする。")
    print(f"  表紙: title.xml を固定流用し、テキストだけ差し替える")
    print(f"  本文スライド: content-tpl.xml の上部ヘッダー帯だけを流用し、本文エリアは新規生成する")


def _remove_obsolete_fixed_files(fixed_dir: Path) -> None:
    obsolete = [
        "section.xml",
        "section.xml.rels",
        "closing.xml",
        "closing.xml.rels",
    ]
    for name in obsolete:
        path = fixed_dir / name
        if path.exists():
            path.unlink()


def _content_template_has_header(xml_path: Path) -> bool:
    try:
        root = ET.parse(str(xml_path)).getroot()
    except Exception:
        return False
    texts = []
    for node in root.findall(".//{http://schemas.openxmlformats.org/drawingml/2006/main}t"):
        text = (node.text or "").strip()
        if text:
            texts.append(text)
    non_page_texts = [text for text in texts if not re.fullmatch(r"\d{1,3}", text)]
    if non_page_texts:
        return True
    for grp in root.findall(".//{http://schemas.openxmlformats.org/presentationml/2006/main}grpSp"):
        off = grp.find(".//{http://schemas.openxmlformats.org/drawingml/2006/main}off")
        ext = grp.find(".//{http://schemas.openxmlformats.org/drawingml/2006/main}ext")
        if off is None or ext is None:
            continue
        y = int(off.attrib.get("y", "9999999"))
        w = int(ext.attrib.get("cx", "0"))
        if y < 200_000 and w > 15_000_000:
            return True
    return False


def _pick_better_content_candidate(zf, all_names, candidates: list[dict], current_slide_index: int):
    ordered = sorted(
        candidates,
        key=lambda item: (CONTENT_TPL_PRIORITY.index(item["useCase"]), -item["score"])
    )
    with tempfile.TemporaryDirectory(prefix="content-tpl-check-") as td:
        td_path = Path(td)
        for item in ordered:
            slide_num = item["slideIndex"]
            if slide_num == current_slide_index:
                continue
            xml_name = f"ppt/slides/slide{slide_num}.xml"
            if xml_name not in all_names:
                continue
            check_path = td_path / f"slide{slide_num}.xml"
            check_path.write_bytes(zf.read(xml_name))
            _strip_content_area(check_path)
            if _content_template_has_header(check_path):
                return item
    return None


def _strip_content_area(xml_path: Path) -> None:
    """
    コンテンツレイアウトスライドから、ヘッダー帯以外のテキストボックスを削除する。
    判定基準:
      - ヘッダー帯 (y < 1.2") に位置する shape は保持
      - brand-mark / page-number 位置の shape は保持
      - それ以外のテキストボックス (txBox="1" または text が多い shape) は削除
    """
    if not xml_path.exists():
        return

    text = xml_path.read_text(encoding="utf-8")

    # ヘッダー帯ボーダー（EMU: 1.2" = 1097280 EMU）
    HEADER_Y_EMU = 1_097_280
    # page-number Y（EMU: ~10.57" = 9663480 EMU）
    PAGE_NUM_Y_LOW = 9_000_000

    # shape ごとに処理: <p:sp> または <p:grpSp> を判定
    # 簡易アプローチ: <p:sp> タグを探し、y 座標を見て除外
    def get_y(sp_xml: str) -> int:
        m = re.search(r'<a:off[^>]*y="(\d+)"', sp_xml)
        return int(m.group(1)) if m else 0

    def is_header_group(sp_xml: str) -> bool:
        """ヘッダー帯グループ: y=0 から始まり全幅（w≒18288000）"""
        ym = re.search(r'<a:off[^>]*y="(\d+)"', sp_xml)
        wm = re.search(r'<a:ext[^>]*cx="(\d+)"', sp_xml)
        y  = int(ym.group(1)) if ym else 9999999
        w  = int(wm.group(1)) if wm else 0
        return y < 200_000 and w > 15_000_000

    # <p:sp> ... </p:sp> を1つずつ取り出して判定
    result = text
    sp_pattern = re.compile(r'(<p:sp\b.*?</p:sp>)', re.DOTALL)
    grp_pattern = re.compile(r'(<p:grpSp\b.*?</p:grpSp>)', re.DOTALL)

    # grpSp はヘッダー帯グループを保持し、その他は削除
    for m in grp_pattern.finditer(text):
        sp_xml = m.group(1)
        if not is_header_group(sp_xml):
            result = result.replace(sp_xml, "", 1)

    # p:sp のうち、ヘッダー帯(y<HEADER_Y_EMU)外かつ page-number でないものを削除
    for m in sp_pattern.finditer(result):
        sp_xml = m.group(1)
        y = get_y(sp_xml)
        if y > HEADER_Y_EMU and y < PAGE_NUM_Y_LOW:
            result = result.replace(sp_xml, "", 1)

    xml_path.write_text(result, encoding="utf-8")


if __name__ == "__main__":
    main()
