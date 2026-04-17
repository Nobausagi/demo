#!/usr/bin/env python3
"""
pptx-diff.py - 2つのPPTXファイルを比較し、デザイン変更点を出力

Usage:
    python3 scripts/pptx-diff.py before.pptx after.pptx
    python3 scripts/pptx-diff.py before.pptx after.pptx --output diff.json
    python3 scripts/pptx-diff.py before.pptx after.pptx --json
"""

import sys
import json
import argparse
from pathlib import Path
from collections import Counter, defaultdict

try:
    from pptx import Presentation
    from pptx.util import Emu
except ImportError:
    print("ERROR: python-pptx が必要です: pip install python-pptx", file=sys.stderr)
    sys.exit(1)


# ── 単位変換 ──────────────────────────────────────────────────

def emu_to_in(emu):
    return round(emu / 914400, 3) if emu is not None else None

def emu_to_pt(emu):
    return round(emu / 12700, 1) if emu is not None else None

def rgb_to_hex(color_obj):
    try:
        rgb = color_obj.rgb
        return f"{rgb.red:02X}{rgb.green:02X}{rgb.blue:02X}"
    except Exception:
        return None


# ── シェイプ情報取得 ─────────────────────────────────────────

def get_shape_props(shape):
    props = {
        "id":     shape.shape_id,
        "name":   shape.name,
        "left":   emu_to_in(shape.left),
        "top":    emu_to_in(shape.top),
        "width":  emu_to_in(shape.width),
        "height": emu_to_in(shape.height),
    }

    if not shape.has_text_frame:
        return props

    tf = shape.text_frame
    props["text"] = tf.text[:80]

    # 最初の有意なランからフォント情報を収集
    font_size = font_name = font_bold = font_color = None
    for para in tf.paragraphs:
        for run in para.runs:
            if not run.text.strip():
                continue
            if font_size is None and run.font.size:
                font_size = emu_to_pt(run.font.size)
            if font_name is None and run.font.name:
                font_name = run.font.name
            if font_bold is None and run.font.bold is not None:
                font_bold = run.font.bold
            if font_color is None:
                font_color = rgb_to_hex(run.font.color) if run.font.color else None
        if font_size is not None:
            break

    props["font_size"]  = font_size
    props["font_name"]  = font_name
    props["font_bold"]  = font_bold
    props["font_color"] = font_color
    return props


# ── 差分検出 ─────────────────────────────────────────────────

POS_THRESH  = 0.05   # inch
SIZE_THRESH = 0.05   # inch
FONT_THRESH = 0.5    # pt

def diff_shapes(p1, p2, slide_num):
    changes = []
    label = f"スライド{slide_num}「{p1.get('name', '?')}」"

    # 位置
    for key, ja in [("left", "X位置"), ("top", "Y位置")]:
        b, a = p1.get(key), p2.get(key)
        if b is not None and a is not None and abs(b - a) > POS_THRESH:
            changes.append(dict(
                type=key, shape=p1["name"], slide=slide_num,
                before=b, after=a, unit="in",
                desc=f"{label} の{ja}: {b}in → {a}in",
            ))

    # サイズ
    for key, ja in [("width", "幅"), ("height", "高さ")]:
        b, a = p1.get(key), p2.get(key)
        if b is not None and a is not None and abs(b - a) > SIZE_THRESH:
            changes.append(dict(
                type=key, shape=p1["name"], slide=slide_num,
                before=b, after=a, unit="in",
                desc=f"{label} の{ja}: {b}in → {a}in",
            ))

    # フォントサイズ
    b, a = p1.get("font_size"), p2.get("font_size")
    if b is not None and a is not None and abs(b - a) > FONT_THRESH:
        changes.append(dict(
            type="font_size", shape=p1["name"], slide=slide_num,
            before=b, after=a, unit="pt",
            desc=f"{label} のフォントサイズ: {b}pt → {a}pt",
        ))

    # フォントカラー
    b, a = p1.get("font_color"), p2.get("font_color")
    if b and a and b != a:
        changes.append(dict(
            type="font_color", shape=p1["name"], slide=slide_num,
            before=b, after=a, unit="hex",
            desc=f"{label} の文字色: {b} → {a}",
        ))

    # テキスト変更（参考）
    b, a = p1.get("text", ""), p2.get("text", "")
    if b != a:
        changes.append(dict(
            type="text", shape=p1["name"], slide=slide_num,
            before=b[:40], after=a[:40], unit="str",
            desc=f"{label} のテキスト変更",
        ))

    return changes


def shape_signature(shape):
    props = get_shape_props(shape)
    text = (props.get("text") or "").strip()
    return (
        props.get("name"),
        text[:40],
        round(props.get("left") or 0, 1),
        round(props.get("top") or 0, 1),
        round(props.get("width") or 0, 1),
        round(props.get("height") or 0, 1),
    )


def geom_distance(s1, s2):
    p1 = get_shape_props(s1)
    p2 = get_shape_props(s2)
    total = 0
    for key in ("left", "top", "width", "height"):
        a = p1.get(key) or 0
        b = p2.get(key) or 0
        total += abs(a - b)
    return total


def match_shapes(shapes1, shapes2):
    """名前・テキスト・位置を使ってシェイプをマッチング"""
    unmatched2 = list(shapes2)
    pairs = []

    # まず signature 完全一致を優先
    for s1 in shapes1:
        sig1 = shape_signature(s1)
        exact = next((s2 for s2 in unmatched2 if shape_signature(s2) == sig1), None)
        if exact is not None:
            pairs.append((s1, exact))
            unmatched2.remove(exact)
        else:
            pairs.append((s1, None))

    # 残りを近い geometry で埋める
    resolved = []
    for s1, s2 in pairs:
        if s2 is not None:
            resolved.append((s1, s2))
            continue
        if not unmatched2:
            resolved.append((s1, None))
            continue
        nearest = min(unmatched2, key=lambda candidate: geom_distance(s1, candidate))
        if geom_distance(s1, nearest) <= 1.5:
            resolved.append((s1, nearest))
            unmatched2.remove(nearest)
        else:
            resolved.append((s1, None))

    for s2 in unmatched2:
        resolved.append((None, s2))

    return resolved


# ── デザインルール生成 ────────────────────────────────────────

def extract_design_rules(all_changes):
    """変更パターンからSKILL.md用のデザインルールを生成"""
    rules = []

    # フォントサイズ変化 → ルール化
    fs_changes = [c for c in all_changes if c["type"] == "font_size"]
    if fs_changes:
        by_shape = defaultdict(list)
        for c in fs_changes:
            by_shape[c["shape"]].append(c["after"])
        for shape, sizes in by_shape.items():
            most_common = Counter(sizes).most_common(1)[0][0]
            rules.append(f"「{shape}」のフォントサイズは {most_common}pt を使用")

    # top位置変化 → ルール化
    top_changes = [c for c in all_changes if c["type"] == "top"]
    if top_changes:
        by_shape = defaultdict(list)
        for c in top_changes:
            by_shape[c["shape"]].append(c["after"])
        for shape, tops in by_shape.items():
            avg = round(sum(tops) / len(tops), 2)
            rules.append(f"「{shape}」のtop位置は {avg}in")

    # left位置変化 → ルール化
    left_changes = [c for c in all_changes if c["type"] == "left"]
    if left_changes:
        by_shape = defaultdict(list)
        for c in left_changes:
            by_shape[c["shape"]].append(c["after"])
        for shape, lefts in by_shape.items():
            avg = round(sum(lefts) / len(lefts), 2)
            rules.append(f"「{shape}」のleft位置は {avg}in")

    # 文字色変化 → ルール化
    color_changes = [c for c in all_changes if c["type"] == "font_color"]
    if color_changes:
        by_shape = defaultdict(list)
        for c in color_changes:
            by_shape[c["shape"]].append(c["after"])
        for shape, colors in by_shape.items():
            most_common = Counter(colors).most_common(1)[0][0]
            rules.append(f"「{shape}」の文字色は {most_common}")

    # 幅・高さ変化 → ルール化
    for key, ja in [("width", "幅"), ("height", "高さ")]:
        size_changes = [c for c in all_changes if c["type"] == key]
        if size_changes:
            by_shape = defaultdict(list)
            for c in size_changes:
                by_shape[c["shape"]].append(c["after"])
            for shape, vals in by_shape.items():
                avg = round(sum(vals) / len(vals), 2)
                rules.append(f"「{shape}」の{ja}は {avg}in")

    return rules


# ── メイン比較 ────────────────────────────────────────────────

def compare(path1, path2):
    prs1 = Presentation(path1)
    prs2 = Presentation(path2)

    all_changes = []
    slide_results = []

    n1, n2 = len(prs1.slides), len(prs2.slides)

    if n1 != n2:
        all_changes.append(dict(
            type="slide_count", slide=None,
            before=n1, after=n2, unit="count",
            desc=f"スライド数: {n1} → {n2}",
        ))

    for i in range(min(n1, n2)):
        slide1, slide2 = prs1.slides[i], prs2.slides[i]
        slide_num = i + 1
        slide_changes = []

        # 背景色
        try:
            h1 = rgb_to_hex(slide1.background.fill.fore_color)
            h2 = rgb_to_hex(slide2.background.fill.fore_color)
            if h1 and h2 and h1 != h2:
                c = dict(type="background", slide=slide_num, shape="(背景)",
                         before=h1, after=h2, unit="hex",
                         desc=f"スライド{slide_num} の背景色: {h1} → {h2}")
                slide_changes.append(c)
                all_changes.append(c)
        except Exception:
            pass

        # シェイプ
        shapes1 = list(slide1.shapes)
        shapes2 = list(slide2.shapes)

        # シェイプ数差
        if len(shapes1) != len(shapes2):
            delta = len(shapes2) - len(shapes1)
            c = dict(type="shape_count", slide=slide_num, shape=None,
                     before=len(shapes1), after=len(shapes2), unit="count",
                     desc=f"スライド{slide_num} のシェイプ数: {len(shapes1)} → {len(shapes2)} ({'追加' if delta > 0 else '削除'} {abs(delta)}個)")
            slide_changes.append(c)
            all_changes.append(c)

        for s1, s2 in match_shapes(shapes1, shapes2):
            if s1 is None:
                c = dict(type="shape_added", slide=slide_num, shape=s2.name, before=None, after=s2.name, unit="name",
                         desc=f"スライド{slide_num} にシェイプ追加「{s2.name}」")
                slide_changes.append(c); all_changes.append(c)
            elif s2 is None:
                c = dict(type="shape_removed", slide=slide_num, shape=s1.name, before=s1.name, after=None, unit="name",
                         desc=f"スライド{slide_num} からシェイプ削除「{s1.name}」")
                slide_changes.append(c); all_changes.append(c)
            else:
                diffs = diff_shapes(get_shape_props(s1), get_shape_props(s2), slide_num)
                slide_changes.extend(diffs)
                all_changes.extend(diffs)

        if slide_changes:
            slide_results.append({"slide": slide_num, "changes": slide_changes})

    return {
        "summary": {
            "file_before":   str(path1),
            "file_after":    str(path2),
            "slides_before": n1,
            "slides_after":  n2,
            "total_changes": len(all_changes),
        },
        "slides":       slide_results,
        "all_changes":  all_changes,
        "design_rules": extract_design_rules(all_changes),
    }


def format_human(result):
    lines = []
    s = result["summary"]
    lines.append(f"\n{'='*55}")
    lines.append(f" PPTX 差分比較")
    lines.append(f"{'='*55}")
    lines.append(f"  変更前: {s['file_before']}")
    lines.append(f"  変更後: {s['file_after']}")
    lines.append(f"  変更数: {s['total_changes']} 件")

    if result["all_changes"]:
        lines.append(f"\n── 変更一覧 {'─'*38}")
        for c in result["all_changes"]:
            lines.append(f"  • {c['desc']}")

    if result["design_rules"]:
        lines.append(f"\n── 抽出されたデザインルール {'─'*28}")
        for r in result["design_rules"]:
            lines.append(f"  → {r}")

    if s["total_changes"] == 0:
        lines.append("\n  変更なし（2つのファイルは同じデザインです）")

    return "\n".join(lines)


def main():
    parser = argparse.ArgumentParser(description="PPTX差分比較ツール")
    parser.add_argument("before",          help="変更前のPPTXファイル")
    parser.add_argument("after",           help="変更後のPPTXファイル")
    parser.add_argument("--output", "-o",  help="JSON出力ファイルパス")
    parser.add_argument("--json",          action="store_true", help="JSON形式で標準出力")
    args = parser.parse_args()

    result = compare(args.before, args.after)

    if args.output:
        Path(args.output).write_text(
            json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8"
        )
        print(f"✓ 差分を保存: {args.output}", file=sys.stderr)
        # 人間向けサマリーも stderr に出す
        print(format_human(result), file=sys.stderr)
    elif args.json:
        print(json.dumps(result, ensure_ascii=False, indent=2))
    else:
        print(format_human(result))


if __name__ == "__main__":
    main()
