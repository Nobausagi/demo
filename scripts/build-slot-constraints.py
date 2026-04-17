#!/usr/bin/env python3
from __future__ import annotations

import argparse
import json
import re
import zipfile
from pathlib import Path

from lxml import etree

from pptx_text_fit import infer_shape_constraints

ROOT = Path(__file__).resolve().parent.parent
NS_P = "http://schemas.openxmlformats.org/presentationml/2006/main"


def parse_args():
    p = argparse.ArgumentParser()
    p.add_argument("pptx")
    p.add_argument("--slides", nargs="*")
    p.add_argument("--output")
    return p.parse_args()


def parse_slide_list(items):
    if not items:
        return None
    nums = []
    for item in items:
        for part in item.split(","):
            part = part.strip()
            if not part:
                continue
            nums.append(int(part))
    return set(nums)


def main():
    args = parse_args()
    pptx = Path(args.pptx).resolve()
    slide_filter = parse_slide_list(args.slides)
    output = Path(args.output).resolve() if args.output else ROOT / "outlines" / "slot-constraints.json"

    result = {"source": str(pptx), "slides": {}}
    with zipfile.ZipFile(pptx) as zf:
        slide_names = [n for n in zf.namelist() if re.fullmatch(r"ppt/slides/slide\d+\.xml", n)]
        for name in sorted(slide_names, key=lambda x: int(re.search(r"slide(\d+)\.xml", x).group(1))):
            slide_no = int(re.search(r"slide(\d+)\.xml", name).group(1))
            if slide_filter and slide_no not in slide_filter:
                continue
            root = etree.fromstring(zf.read(name))
            slots = []
            for i, sp in enumerate(root.findall(f".//{{{NS_P}}}sp"), start=1):
                if sp.find(f"./{{{NS_P}}}txBody") is None:
                    continue
                c = infer_shape_constraints(sp)
                if not c["original_texts"]:
                    continue
                slots.append({
                    "shape_index": i,
                    "single_line": c["single_line"],
                    "max_lines": c["max_lines"],
                    "max_chars": c["max_chars"],
                    "base_font_pt": round(c["base_font_pt"], 2),
                    "original_texts": c["original_texts"],
                })
            result["slides"][str(slide_no)] = slots

    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"✓ 出力: {output}")


if __name__ == "__main__":
    main()
