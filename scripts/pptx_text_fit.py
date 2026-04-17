#!/usr/bin/env python3
from __future__ import annotations

import math
from statistics import median

NS_A = "http://schemas.openxmlformats.org/drawingml/2006/main"
NS_P = "http://schemas.openxmlformats.org/presentationml/2006/main"

EMU_PER_PT = 12700
DEFAULT_LR_INS = 91440
DEFAULT_TB_INS = 45720
LINE_HEIGHT_FACTOR = 1.22
MIN_FONT_SCALE = 0.62


def qn(ns: str, tag: str) -> str:
    return f"{{{ns}}}{tag}"


def iter_text_shapes(tree):
    for sp in tree.iter(qn(NS_P, "sp")):
        if sp.find(f"./{qn(NS_P, 'txBody')}") is not None:
            yield sp


def find_ancestor_shape(node):
    current = node
    while current is not None:
        if current.tag == qn(NS_P, "sp"):
            return current
        current = current.getparent()
    return None


def shape_text(sp) -> list[str]:
    texts = []
    for para in sp.findall(f"./{qn(NS_P, 'txBody')}/{qn(NS_A, 'p')}"):
        runs = para.findall(f"./{qn(NS_A, 'r')}")
        text = "".join((r.findtext(f"./{qn(NS_A, 't')}") or "") for r in runs).strip()
        if text:
            texts.append(text)
    return texts


def infer_shape_constraints(sp) -> dict:
    texts = shape_text(sp)
    usable_w, usable_h, _tx_body, _body_pr = _shape_box_metrics(sp)
    sizes = _extract_font_sizes(sp)
    base_font_pt = median(sizes) if sizes else 18.0
    single_line = len(texts) == 1 and "\n" not in texts[0]
    estimated_original_lines = _required_lines(texts, usable_w, base_font_pt, single_line) if texts else 1
    return {
        "single_line": single_line and estimated_original_lines <= 1,
        "max_lines": max(1, estimated_original_lines),
        "base_font_pt": base_font_pt,
        "original_texts": texts,
        "usable_w_pt": usable_w,
        "usable_h_pt": usable_h,
        "max_chars": max((len(t) for t in texts), default=0),
    }


def _get_body_pr(sp):
    tx_body = sp.find(f"./{qn(NS_P, 'txBody')}")
    if tx_body is None:
        return None, None
    body_pr = tx_body.find(f"./{qn(NS_A, 'bodyPr')}")
    return tx_body, body_pr


def _int_attr(node, name: str, default: int) -> int:
    if node is None:
        return default
    raw = node.get(name)
    if raw is None:
        return default
    try:
        return int(raw)
    except ValueError:
        return default


def _shape_box_metrics(sp):
    xfrm = sp.find(f".//{qn(NS_A, 'xfrm')}")
    ext = xfrm.find(f"./{qn(NS_A, 'ext')}") if xfrm is not None else None
    cx = _int_attr(ext, "cx", 0)
    cy = _int_attr(ext, "cy", 0)
    tx_body, body_pr = _get_body_pr(sp)
    l_ins = _int_attr(body_pr, "lIns", DEFAULT_LR_INS)
    r_ins = _int_attr(body_pr, "rIns", DEFAULT_LR_INS)
    t_ins = _int_attr(body_pr, "tIns", DEFAULT_TB_INS)
    b_ins = _int_attr(body_pr, "bIns", DEFAULT_TB_INS)
    usable_w = max(0, cx - l_ins - r_ins) / EMU_PER_PT
    usable_h = max(0, cy - t_ins - b_ins) / EMU_PER_PT
    return usable_w, usable_h, tx_body, body_pr


def _extract_font_sizes(sp) -> list[float]:
    sizes = []
    for rpr in sp.findall(f".//{qn(NS_A, 'rPr')}"):
        sz = rpr.get("sz")
        if sz:
            try:
                sizes.append(int(sz) / 100.0)
            except ValueError:
                pass
    for rpr in sp.findall(f".//{qn(NS_A, 'endParaRPr')}"):
        sz = rpr.get("sz")
        if sz:
            try:
                sizes.append(int(sz) / 100.0)
            except ValueError:
                pass
    return sizes


def _char_units(text: str) -> float:
    units = 0.0
    for ch in text:
        if ch in " \t":
            units += 0.32
        elif ch in ".,:;!|iIl'`()[]":
            units += 0.38
        elif ord(ch) > 127:
            units += 1.0
        elif ch.isupper() or ch.isdigit():
            units += 0.72
        else:
            units += 0.58
    return units


def _required_lines(texts: list[str], usable_w_pt: float, font_pt: float, single_line: bool) -> int:
    if usable_w_pt <= 1 or font_pt <= 1:
        return 999
    if single_line:
        total_width = _char_units(" ".join(texts)) * font_pt * 0.92
        return 1 if total_width <= usable_w_pt else 2
    total = 0
    for text in texts:
        width = _char_units(text) * font_pt * 0.92
        total += max(1, math.ceil(width / usable_w_pt))
    return total


def _max_lines(usable_h_pt: float, font_pt: float, para_count: int) -> int:
    if usable_h_pt <= 1 or font_pt <= 1:
        return 1
    line_capacity = max(1, math.floor(usable_h_pt / (font_pt * LINE_HEIGHT_FACTOR)))
    return max(1, line_capacity)


def _set_autofit(tx_body, body_pr, font_scale: float, single_line: bool):
    if tx_body is None or body_pr is None:
        return
    if single_line:
        body_pr.set("wrap", "none")
    elif body_pr.get("wrap") == "none":
        body_pr.attrib.pop("wrap", None)

    for child in list(tx_body):
        if child.tag in {
            qn(NS_A, "noAutofit"),
            qn(NS_A, "spAutoFit"),
            qn(NS_A, "normAutofit"),
        }:
            tx_body.remove(child)
    tx_body.append(
        etree_element(
            qn(NS_A, "normAutofit"),
            {
                "fontScale": str(max(int(font_scale * 100000), int(MIN_FONT_SCALE * 100000))),
                "lnSpcReduction": "20000",
            },
        )
    )


def etree_element(tag: str, attrs: dict):
    from lxml import etree
    return etree.Element(tag, attrs)


def _scale_run_sizes(sp, scale: float):
    for tag_name in ("rPr", "endParaRPr"):
        for rpr in sp.findall(f".//{qn(NS_A, tag_name)}"):
            sz = rpr.get("sz")
            if not sz:
                continue
            try:
                original = int(sz)
            except ValueError:
                continue
            rpr.set("sz", str(max(900, int(original * scale))))


def fit_shape_text(sp, constraints: dict | None = None):
    texts = shape_text(sp)
    if not texts:
        return

    usable_w, usable_h, tx_body, body_pr = _shape_box_metrics(sp)
    sizes = _extract_font_sizes(sp)
    base_font_pt = (constraints or {}).get("base_font_pt") or (median(sizes) if sizes else 18.0)
    single_line = (constraints or {}).get("single_line")
    if single_line is None:
        single_line = len(texts) == 1 and "\n" not in texts[0] and len(texts[0]) <= 28
    allowed_lines = (constraints or {}).get("max_lines")

    chosen_scale = None
    for scale in (1.0, 0.97, 0.94, 0.91, 0.88, 0.85, 0.82, 0.79, 0.76, 0.73, 0.70, 0.67, 0.64, 0.61):
        font_pt = base_font_pt * scale
        required = _required_lines(texts, usable_w, font_pt, single_line)
        allowed = 1 if single_line else (allowed_lines or _max_lines(usable_h, font_pt, len(texts)))
        if required <= allowed:
            chosen_scale = scale
            break

    if chosen_scale is None:
        chosen_scale = MIN_FONT_SCALE

    _set_autofit(tx_body, body_pr, chosen_scale, single_line)
    if chosen_scale < 0.999:
        _scale_run_sizes(sp, chosen_scale)
