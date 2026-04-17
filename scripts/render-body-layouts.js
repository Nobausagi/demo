#!/usr/bin/env node

const fs = require("fs");
const path = require("path");
const PptxGenJS = require("pptxgenjs");

const ROOT = path.resolve(__dirname, "..");
const SHAPE_TYPE = new PptxGenJS().ShapeType;

function parseArgs(argv) {
  const result = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith("--")) {
      const key = arg.slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith("-")) {
        result[key] = next;
        i++;
      } else {
        result[key] = true;
      }
    } else {
      result._.push(arg);
    }
  }
  return result;
}

function loadJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function softColor(hex, fallback) {
  const value = (hex || fallback || "0E59C2").replace(/^#/, "").toUpperCase();
  return `F5${value.slice(0, 2)}${value.slice(2, 4)}`;
}

function buildTheme(plan) {
  const designSystem = plan.designSystem || {};
  const colors = designSystem.colors || {};
  const fonts = designSystem.fonts || {};
  const fontScale = designSystem.fontScale || {};
  const placements = designSystem.placements || {};
  const contentArea = placements.contentArea || { x: 1.2, y: 1.4, w: 10.9, h: 5.5 };
  const slideSize = designSystem.slideSize || {};
  const fallbackBody = fonts.body || fonts.header || "Calibri";

  return {
    colors: {
      primary: colors.primary || "0E59C2",
      primaryDark: colors.primaryDark || "3D3D3D",
      accent: colors.accent || "C0504D",
      text: colors.text || "1F2933",
      textMuted: colors.textMuted || "6B7280",
      textLight: colors.textLight || "FFFFFF",
      bg: colors.bg || "FFFFFF",
      panel: softColor(colors.primary, "0E59C2"),
      panelAlt: softColor(colors.accent, "C0504D"),
      line: colors.primaryDark || "CBD5E1",
    },
    fonts: {
      header: fonts.header || "Calibri",
      body: fallbackBody,
    },
    fontScale: {
      title: Number(fontScale.title || 28),
      heading: Number(fontScale.heading || 24),
      subheading: Number(fontScale.subheading || 18),
      body: Number(fontScale.body || 16),
      caption: Number(fontScale.caption || 11),
      emphasis: Number(fontScale.emphasis || 24),
    },
    contentArea,
    slideSize: {
      w_inch: Number(slideSize.w_inch || 13.333),
      h_inch: Number(slideSize.h_inch || 7.5),
    },
  };
}

function splitList(text, separator = "|") {
  return String(text || "")
    .split(separator)
    .map(item => item.trim())
    .filter(Boolean);
}

function parseColumn(text) {
  const parts = String(text || "")
    .split(":")
    .map(item => item.trim())
    .filter(Boolean);
  return {
    title: parts[0] || "",
    bullets: parts.slice(1),
  };
}

function parseStat(text) {
  const parts = splitList(text, "|");
  return {
    value: parts[0] || "",
    label: parts.slice(1).join(" | "),
  };
}

function parseStep(text) {
  const parts = String(text || "")
    .split(":")
    .map(item => item.trim())
    .filter(Boolean);
  return {
    label: parts[0] || "",
    description: parts.slice(1).join(": "),
  };
}

function addText(slide, text, opts) {
  if (!text) return;
  slide.addText(String(text), {
    margin: 0,
    fit: "shrink",
    breakLine: false,
    ...opts,
  });
}

function addHeadline(slide, text, theme, area, y) {
  addText(slide, text, {
    x: area.x,
    y,
    w: area.w,
    h: 0.55,
    fontFace: theme.fonts.header,
    fontSize: theme.fontScale.heading,
    bold: true,
    color: theme.colors.primaryDark,
  });
}

function addLead(slide, text, theme, area, y, h = 0.55) {
  addText(slide, text, {
    x: area.x,
    y,
    w: area.w,
    h,
    fontFace: theme.fonts.body,
    fontSize: theme.fontScale.subheading,
    color: theme.colors.textMuted,
  });
}

function addSectionMarker(slide, theme, area, y) {
  slide.addShape(SHAPE_TYPE.rect, {
    x: area.x,
    y,
    w: 0.22,
    h: 0.72,
    fill: { color: theme.colors.primary },
    line: { color: theme.colors.primary },
  });
}

function addBulletList(slide, items, theme, area, startY, options = {}) {
  const x = options.x || area.x;
  const w = options.w || area.w;
  const itemGap = options.itemGap || 0.7;
  const badgeColor = options.badgeColor || theme.colors.primary;
  items.forEach((item, idx) => {
    const y = startY + idx * itemGap;
    slide.addShape(SHAPE_TYPE.roundRect, {
      x,
      y: y + 0.08,
      w: 0.34,
      h: 0.34,
      rectRadius: 0.08,
      fill: { color: badgeColor },
      line: { color: badgeColor },
    });
    addText(slide, item, {
      x: x + 0.5,
      y,
      w: w - 0.5,
      h: 0.5,
      fontFace: theme.fonts.body,
      fontSize: theme.fontScale.body,
      color: theme.colors.text,
    });
  });
}

function renderAgenda(slide, planSlide, theme) {
  const area = theme.contentArea;
  const items = planSlide.bodyBlocks.keyPoints || [];
  const columns = items.length > 4 ? 2 : 1;
  const splitIndex = columns === 2 ? Math.ceil(items.length / 2) : items.length;
  const leftItems = items.slice(0, splitIndex);
  const rightItems = items.slice(splitIndex);
  if (planSlide.bodyBlocks.lead[0]) {
    addLead(slide, planSlide.bodyBlocks.lead[0], theme, area, area.y + 0.08, 0.5);
  }
  addBulletList(slide, leftItems, theme, area, area.y + 0.85, {
    x: area.x,
    w: columns === 2 ? area.w / 2 - 0.35 : area.w,
    itemGap: 0.82,
  });
  if (rightItems.length) {
    addBulletList(slide, rightItems, theme, area, area.y + 0.85, {
      x: area.x + area.w / 2 + 0.1,
      w: area.w / 2 - 0.1,
      itemGap: 0.82,
      badgeColor: theme.colors.accent,
    });
  }
}

function renderSectionMessage(slide, planSlide, theme) {
  const area = theme.contentArea;
  addSectionMarker(slide, theme, area, area.y + 1.4);
  addText(slide, planSlide.bodyBlocks.lead[0] || planSlide.bodyBlocks.headline[0] || planSlide.title, {
    x: area.x + 0.45,
    y: area.y + 1.05,
    w: area.w - 0.45,
    h: 0.95,
    fontFace: theme.fonts.header,
    fontSize: theme.fontScale.title + 2,
    bold: true,
    color: theme.colors.primaryDark,
  });
  if (planSlide.bodyBlocks.note[0]) {
    addLead(slide, planSlide.bodyBlocks.note[0], theme, {
      ...area,
      x: area.x + 0.45,
      w: area.w - 0.45,
    }, area.y + 2.35, 0.72);
  }
}

function renderGeneralContent(slide, planSlide, theme) {
  const area = theme.contentArea;
  const lead = planSlide.bodyBlocks.lead[0] || "";
  const points = planSlide.bodyBlocks.keyPoints || [];
  let currentY = area.y + 0.12;
  if (lead) {
    addLead(slide, lead, theme, area, currentY, 0.65);
    currentY += 0.8;
  }
  if (points.length) {
    addBulletList(slide, points, theme, area, currentY, {
      itemGap: points.length >= 4 ? 0.72 : 0.85,
    });
    return;
  }
  slide.addShape(SHAPE_TYPE.roundRect, {
    x: area.x,
    y: currentY + 0.1,
    w: area.w,
    h: 2.0,
    rectRadius: 0.12,
    fill: { color: theme.colors.panel },
    line: { color: theme.colors.primary, width: 1 },
  });
  addText(slide, lead || planSlide.narrativeGoal || "brief の要点をもとに、ここに本文メッセージを組み立てる。", {
    x: area.x + 0.35,
    y: currentY + 0.45,
    w: area.w - 0.7,
    h: 1.1,
    fontFace: theme.fonts.header,
    fontSize: theme.fontScale.subheading + 1,
    bold: true,
    color: theme.colors.primaryDark,
  });
}

function renderCompare(slide, planSlide, theme) {
  const area = theme.contentArea;
  const columns = (planSlide.bodyBlocks.columns || []).map(parseColumn);
  const width = (area.w - 0.45) / 2;
  columns.forEach((col, idx) => {
    const x = area.x + idx * (width + 0.45);
    slide.addShape(SHAPE_TYPE.roundRect, {
      x,
      y: area.y + 1.0,
      w: width,
      h: 4.2,
      rectRadius: 0.12,
      fill: { color: idx === 0 ? theme.colors.panel : theme.colors.panelAlt },
      line: { color: idx === 0 ? theme.colors.primary : theme.colors.accent, width: 1 },
    });
    addText(slide, col.title, {
      x: x + 0.3,
      y: area.y + 0.78,
      w: width - 0.6,
      h: 0.45,
      fontFace: theme.fonts.header,
      fontSize: theme.fontScale.subheading + 2,
      bold: true,
      color: idx === 0 ? theme.colors.primaryDark : theme.colors.accent,
    });
    addBulletList(slide, col.bullets, theme, area, area.y + 1.9, {
      x: x + 0.3,
      w: width - 0.6,
      itemGap: 0.8,
      badgeColor: idx === 0 ? theme.colors.primary : theme.colors.accent,
    });
  });
}

function buildFallbackStats(planSlide) {
  const title = planSlide.bodyBlocks.headline[0] || planSlide.title || "";
  if (title.includes("ROI")) {
    return [
      { value: "生産性", label: "工数削減だけでなく、判断品質まで含めて見る" },
      { value: "リスク低減", label: "安全利用ルールとガバナンス整備を評価に含める" },
      { value: "価値創出", label: "提案数や改善案数など新しい成果も追う" },
    ];
  }
  if (title.includes("KPI")) {
    return [
      { value: "先行指標", label: "受講率、利用率、対象業務の設定状況" },
      { value: "成果指標", label: "削減時間、レビュー品質、提案量の変化" },
      { value: "組織効果", label: "管理職理解や定着度まで含めて確認" },
    ];
  }
  return [
    { value: "要点整理", label: planSlide.bodyBlocks.lead[0] || planSlide.narrativeGoal || "" },
    { value: "実践開始", label: "現場で使える状態までを本文で設計する" },
    { value: "定着支援", label: "短期成果と継続運用を分けて考える" },
  ];
}

function renderStats(slide, planSlide, theme) {
  const area = theme.contentArea;
  if (planSlide.bodyBlocks.lead[0]) {
    addLead(slide, planSlide.bodyBlocks.lead[0], theme, area, area.y + 0.08, 0.55);
  }
  const stats = (planSlide.bodyBlocks.stats || []).map(parseStat);
  const cards = stats.length ? stats : buildFallbackStats(planSlide);
  const cardWidth = Math.min(5.4, (area.w - 0.5 * (cards.length - 1)) / cards.length);
  cards.forEach((item, idx) => {
    const x = area.x + idx * (cardWidth + 0.25);
    slide.addShape(SHAPE_TYPE.roundRect, {
      x,
      y: area.y + 1.05,
      w: cardWidth,
      h: 2.7,
      rectRadius: 0.12,
      fill: { color: idx % 2 === 0 ? theme.colors.panel : theme.colors.panelAlt },
      line: { color: idx % 2 === 0 ? theme.colors.primary : theme.colors.accent, width: 1.1 },
    });
    addText(slide, item.value, {
      x: x + 0.28,
      y: area.y + 1.35,
      w: cardWidth - 0.56,
      h: 0.6,
      fontFace: theme.fonts.header,
      fontSize: theme.fontScale.emphasis + 2,
      bold: true,
      color: idx % 2 === 0 ? theme.colors.primaryDark : theme.colors.accent,
    });
    addText(slide, item.label, {
      x: x + 0.28,
      y: area.y + 2.15,
      w: cardWidth - 0.56,
      h: 0.95,
      fontFace: theme.fonts.body,
      fontSize: theme.fontScale.body - 2,
      color: theme.colors.text,
    });
  });
}

function renderTimeline(slide, planSlide, theme) {
  const area = theme.contentArea;
  const steps = (planSlide.bodyBlocks.steps || []).map(parseStep);
  const width = Math.min(5.2, (area.w - 0.35 * (steps.length - 1)) / steps.length);
  steps.forEach((step, idx) => {
    const x = area.x + idx * (width + 0.35);
    slide.addShape(SHAPE_TYPE.roundRect, {
      x,
      y: area.y + 0.55,
      w: width,
      h: 3.35,
      rectRadius: 0.12,
      fill: { color: idx % 2 === 0 ? theme.colors.panel : theme.colors.panelAlt },
      line: { color: idx % 2 === 0 ? theme.colors.primary : theme.colors.accent, width: 1 },
    });
    addText(slide, step.label || `STEP ${idx + 1}`, {
      x: x + 0.25,
      y: area.y + 0.78,
      w: width - 0.5,
      h: 0.3,
      fontFace: theme.fonts.body,
      fontSize: theme.fontScale.caption + 1,
      bold: true,
      color: idx % 2 === 0 ? theme.colors.primary : theme.colors.accent,
    });
    addText(slide, step.description || "", {
      x: x + 0.25,
      y: area.y + 1.25,
      w: width - 0.5,
      h: 1.35,
      fontFace: theme.fonts.header,
      fontSize: theme.fontScale.subheading,
      bold: true,
      color: theme.colors.primaryDark,
    });
  });
}

function renderClosing(slide, planSlide, theme) {
  const area = theme.contentArea;
  if (planSlide.bodyBlocks.lead[0]) {
    addLead(slide, planSlide.bodyBlocks.lead[0], theme, area, area.y + 0.08, 0.5);
  }
  addBulletList(slide, planSlide.bodyBlocks.keyPoints || [], theme, area, area.y + 0.85, {
    itemGap: 0.92,
    badgeColor: theme.colors.accent,
  });
  if ((planSlide.bodyBlocks.overflow || []).length) {
    slide.addShape(SHAPE_TYPE.roundRect, {
      x: area.x,
      y: area.y + 3.7,
      w: area.w,
      h: 1.15,
      rectRadius: 0.1,
      fill: { color: theme.colors.panel },
      line: { color: theme.colors.primary, width: 1 },
    });
    addText(slide, (planSlide.bodyBlocks.overflow || []).join(" / "), {
      x: area.x + 0.28,
      y: area.y + 4.25,
      w: area.w - 0.56,
      h: 0.45,
      fontFace: theme.fonts.body,
      fontSize: theme.fontScale.body - 2,
      color: theme.colors.text,
    });
  }
}

function renderPlanSlide(slide, planSlide, theme) {
  if (planSlide.surfaceMode?.type === "fixed-cover-exact-reuse") return;
  const useCase = planSlide.requestedUseCase;
  if (useCase === "agenda") return renderAgenda(slide, planSlide, theme);
  if (useCase === "compare") return renderCompare(slide, planSlide, theme);
  if (useCase === "stats") return renderStats(slide, planSlide, theme);
  if (useCase === "timeline") return renderTimeline(slide, planSlide, theme);
  if (useCase === "section-or-message") return renderSectionMessage(slide, planSlide, theme);
  if (useCase === "closing") return renderClosing(slide, planSlide, theme);
  return renderGeneralContent(slide, planSlide, theme);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const planArg = args._[0];
  const outputArg = args.output || args._[1];
  if (!planArg || !outputArg) {
    console.error("使い方: node scripts/render-body-layouts.js <plan.json> <output.pptx>");
    process.exit(1);
  }

  const planPath = path.resolve(planArg);
  const outputPath = path.resolve(outputArg);
  const plan = loadJson(planPath);
  const theme = buildTheme(plan);
  const pptx = new PptxGenJS();
  const layoutName = "REFERENCE_CUSTOM";
  pptx.defineLayout({
    name: layoutName,
    width: theme.slideSize.w_inch,
    height: theme.slideSize.h_inch,
  });
  pptx.layout = layoutName;
  pptx.author = "OpenAI Codex";
  pptx.company = plan.company || "";
  pptx.subject = path.basename(plan.sourceBrief || planPath);
  pptx.title = path.basename(plan.sourceBrief || planPath, path.extname(plan.sourceBrief || planPath));
  pptx.theme = {
    headFontFace: theme.fonts.header,
    bodyFontFace: theme.fonts.body,
    lang: "ja-JP",
  };

  for (const planSlide of plan.slides || []) {
    const slide = pptx.addSlide();
    renderPlanSlide(slide, planSlide, theme);
  }

  await pptx.writeFile({ fileName: outputPath });
  console.log(`✓ body-only deck を保存: ${path.relative(ROOT, outputPath)}`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
