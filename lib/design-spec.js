"use strict";

function buildDesignSpec({ company, config = {}, design = {}, brand = {} }) {
  const slideSize = normalizeSlideSize(brand.slideSize || design.slideSize || {});
  const colors = buildColorTokens({
    configColors: config.colors || {},
    brandColors: brand.colors || {},
    topColors: design.topColors || [],
  });
  const fonts = buildFonts(config, design, brand);
  const fontScale = buildFontScale(design.topFontSizes || [], brand.fontSizes || {});
  const density = inferDensity(design.slides || []);
  const placements = buildPlacements({
    slideSize,
    placementRules: design.placementRules || {},
    fixedElements: toFixedRoleMap(design.fixedElements || [], brand.fixedElements || {}),
  });
  const spacing = buildSpacing({ slideSize, contentArea: placements.contentArea, density });
  const bodyRecipes = buildBodyRecipes({ density });

  return {
    version: 1,
    company,
    generatedAt: new Date().toISOString(),
    referencePptx: brand.referencePptx || `references/${company}/reference.pptx`,
    sourceFiles: {
      config: `references/${company}/config.json`,
      design: `references/${company}/design.json`,
      brand: `references/${company}/brand.json`,
    },
    preservationRules: {
      cover: brand.reproductionRules?.cover || {
        mode: "exact-layout-reuse",
        source: brand.fixedSlides?.title?.xmlFile || `references/${company}/fixed-slides/title.xml`,
        instruction: "表紙は過去スライドのデザインをそのまま使い、差し替えるのは案件固有の文字情報だけにする。",
      },
      contentHeader: brand.reproductionRules?.contentHeader || {
        mode: "exact-header-reuse",
        source: brand.fixedSlides?.["content-tpl"]?.xmlFile || `references/${company}/fixed-slides/content-tpl.xml`,
        instruction: "各コンテンツスライドの上部ヘッダー帯は過去スライドからそのまま流用し、ロゴ・帯・ページ番号を崩さない。",
      },
      contentBody: {
        mode: "design-spec-driven-generation",
        instruction: "本文は brief と design-spec から新規に組み立てる。参考スライドの本文文言や本文レイアウトをそのまま複製しない。",
      },
    },
    designTokens: {
      slideSize,
      colors,
      fonts,
      fontScale,
      spacing,
      density,
      recurringColors: (design.topColors || []).slice(0, 8).map(item => item.color),
      recurringFonts: (design.topFonts || []).slice(0, 5).map(item => item.font),
    },
    placements,
    bodyGenerationRules: buildBodyGenerationRules({ colors, fonts, fontScale, spacing }),
    bodyRecipes,
  };
}

function toMarkdown(spec) {
  const lines = [
    "# Design Spec",
    "",
    `- Company: ${spec.company}`,
    `- Reference PPTX: ${spec.referencePptx}`,
    `- Generated: ${spec.generatedAt}`,
    "",
    "## Fixed Reuse",
    "",
    `- Cover: ${spec.preservationRules.cover.mode} / ${spec.preservationRules.cover.source}`,
    `- Cover rule: ${spec.preservationRules.cover.instruction}`,
    `- Content header: ${spec.preservationRules.contentHeader.mode} / ${spec.preservationRules.contentHeader.source}`,
    `- Header rule: ${spec.preservationRules.contentHeader.instruction}`,
    `- Content body: ${spec.preservationRules.contentBody.mode}`,
    `- Body rule: ${spec.preservationRules.contentBody.instruction}`,
    "",
    "## Design Tokens",
    "",
    `- Slide size: ${spec.designTokens.slideSize.w_inch}" x ${spec.designTokens.slideSize.h_inch}"`,
    `- Density: ${spec.designTokens.density}`,
    `- Colors: ${JSON.stringify(spec.designTokens.colors)}`,
    `- Fonts: ${JSON.stringify(spec.designTokens.fonts)}`,
    `- Font scale: ${JSON.stringify(spec.designTokens.fontScale)}`,
    `- Spacing: ${JSON.stringify(spec.designTokens.spacing)}`,
    "",
    "## Placements",
    "",
    `- Brand mark: ${JSON.stringify(spec.placements.brandMark)}`,
    `- Page number: ${JSON.stringify(spec.placements.pageNumber)}`,
    `- Header band: ${JSON.stringify(spec.placements.headerBand)}`,
    `- Footer mark: ${JSON.stringify(spec.placements.footerMark)}`,
    `- Content area: ${JSON.stringify(spec.placements.contentArea)}`,
    `- Fallback icon right: ${JSON.stringify(spec.placements.fallbackIconRight)}`,
    `- Fallback icon left: ${JSON.stringify(spec.placements.fallbackIconLeft)}`,
    "",
    "## Body Generation Rules",
    "",
  ];

  for (const rule of spec.bodyGenerationRules) {
    lines.push(`- ${rule}`);
  }

  lines.push("", "## Body Recipes", "");
  for (const [useCase, recipe] of Object.entries(spec.bodyRecipes || {})) {
    lines.push(`### ${useCase}`);
    lines.push("");
    lines.push(`- Structure: ${recipe.recommendedStructure}`);
    lines.push(`- Max body items: ${recipe.maxBodyItems}`);
    lines.push(`- Visual direction: ${recipe.visualDirection}`);
    lines.push(`- Emphasis rule: ${recipe.emphasisRule}`);
    lines.push("");
  }

  return lines.join("\n");
}

function normalizeSlideSize(value) {
  return {
    w_inch: Number(value.w_inch || 13.333),
    h_inch: Number(value.h_inch || 7.5),
  };
}

function buildColorTokens({ configColors, brandColors, topColors }) {
  const palette = unique(
    [
      brandColors.primary,
      brandColors.primaryDark,
      brandColors.accent,
      ...(brandColors.topUsed || []),
      configColors.primary,
      configColors.primaryDark,
      configColors.accent,
      ...topColors.map(item => item.color),
    ].map(normalizeHex).filter(Boolean)
  );
  const accentPalette = palette.filter(color => !["FFFFFF", "FEFEFE", "000000"].includes(color)).slice(0, 6);

  return {
    primary: normalizeHex(brandColors.primary || configColors.primary || accentPalette[0] || "4F81BD"),
    primaryDark: normalizeHex(brandColors.primaryDark || configColors.primaryDark || accentPalette[1] || "1F497D"),
    accent: normalizeHex(brandColors.accent || configColors.accent || accentPalette[2] || "C0504D"),
    text: normalizeHex(brandColors.text || configColors.text || "1F2933"),
    textMuted: normalizeHex(configColors.textMuted || "6B7280"),
    textLight: normalizeHex(brandColors.textLight || configColors.textLight || "FFFFFF"),
    bg: normalizeHex(brandColors.bg || configColors.bg || "FFFFFF"),
    accentPalette,
  };
}

function buildFonts(config, design, brand) {
  return {
    header: brand.fonts?.header || config.fonts?.header || design.fontRecommendations?.header || "Calibri",
    body: brand.fonts?.body || config.fonts?.body || design.fontRecommendations?.body || config.fonts?.header || "Calibri",
  };
}

function buildFontScale(topFontSizes, brandFontSizes) {
  const ranked = unique(
    topFontSizes
      .map(item => Number(item.pt))
      .filter(Number.isFinite)
      .sort((a, b) => b - a)
  );

  const title = Number(brandFontSizes.title || ranked[0] || 28);
  const heading = Number(brandFontSizes.heading || ranked[1] || Math.max(title - 4, 20));
  const subheading = Number(brandFontSizes.subheading || ranked[2] || Math.max(heading - 4, 18));
  const body = Number(brandFontSizes.body || ranked.find(pt => pt <= 20 && pt >= 14) || 16);
  const caption = Number(brandFontSizes.caption || ranked[ranked.length - 1] || 11);

  return {
    title: round(title),
    heading: round(heading),
    subheading: round(subheading),
    body: round(body),
    caption: round(caption),
    emphasis: round(Math.max(body + 2, subheading)),
  };
}

function inferDensity(slides) {
  const counts = slides
    .map(slide => slide.elementCount)
    .filter(Number.isFinite);
  if (counts.length === 0) return "standard";
  const average = counts.reduce((sum, count) => sum + count, 0) / counts.length;
  if (average >= 14) return "dense";
  if (average <= 7) return "minimal";
  return "standard";
}

function toFixedRoleMap(designFixedElements, brandFixedElements) {
  const fixedMap = {};
  for (const [role, item] of Object.entries(brandFixedElements || {})) {
    fixedMap[role] = item;
  }
  for (const item of designFixedElements || []) {
    if (!item.role || fixedMap[item.role]) continue;
    fixedMap[item.role] = {
      bbox: item.bbox,
      color: item.fillColor,
      text: item.text,
    };
  }
  return fixedMap;
}

function buildPlacements({ slideSize, placementRules, fixedElements }) {
  const slideW = Number(slideSize.w_inch || 13.333);
  const slideH = Number(slideSize.h_inch || 7.5);
  const brandMark = placementRules["brand-mark"]?.bbox || fixedElements["brand-mark"]?.bbox || null;
  const pageNumber = placementRules["page-number"]?.bbox || fixedElements["page-number"]?.bbox || null;
  const headerBand = placementRules["header-band"]?.bbox || fixedElements["header-band"]?.bbox || null;
  const footerMark = placementRules["footer-mark"]?.bbox || fixedElements["footer-mark"]?.bbox || null;
  const marginX = slideW >= 16 ? 1.2 : slideW >= 13 ? 0.95 : 0.75;
  const topBoundary = Math.max(
    bboxBottom(headerBand),
    bboxBottom(brandMark) + 0.3,
    slideH * 0.13
  );
  const bottomBoundary = Math.min(
    pageNumber ? pageNumber.y - 0.35 : slideH - 0.7,
    footerMark ? footerMark.y - 0.2 : slideH - 0.7
  );
  const contentY = round(clamp(topBoundary, 1.05, slideH - 3.2));
  const contentBottom = round(clamp(bottomBoundary, contentY + 3.2, slideH - 0.45));
  const contentArea = {
    x: round(marginX),
    y: contentY,
    w: round(slideW - marginX * 2),
    h: round(contentBottom - contentY),
  };
  const iconW = slideW >= 16 ? 2.8 : 2.0;
  const iconH = iconW;
  const iconY = round(contentArea.y + Math.min(0.7, contentArea.h * 0.12));

  return {
    brandMark,
    pageNumber,
    headerBand,
    footerMark,
    contentArea,
    fallbackIconRight: {
      x: round(contentArea.x + contentArea.w - iconW),
      y: iconY,
      w: iconW,
      h: iconH,
    },
    fallbackIconLeft: {
      x: contentArea.x,
      y: iconY,
      w: iconW,
      h: iconH,
    },
  };
}

function buildSpacing({ slideSize, contentArea, density }) {
  const slideH = Number(slideSize.h_inch || 7.5);
  const reserveTop = round(contentArea.y);
  const reserveBottom = round(slideH - (contentArea.y + contentArea.h));
  const presets = {
    minimal: { sectionGap: 0.48, blockGap: 0.28, listItemGap: 0.14 },
    standard: { sectionGap: 0.42, blockGap: 0.24, listItemGap: 0.12 },
    dense: { sectionGap: 0.34, blockGap: 0.18, listItemGap: 0.09 },
  };

  return {
    reserveTop,
    reserveBottom,
    sectionGap: presets[density].sectionGap,
    blockGap: presets[density].blockGap,
    listItemGap: presets[density].listItemGap,
  };
}

function buildBodyGenerationRules({ colors, fonts, fontScale, spacing }) {
  return [
    "本文は brief の内容から毎回書き起こし、参考スライドの本文文言を流用しない。",
    "表紙と上部ヘッダーは固定流用し、編集してよいのは基本的に content area 内だけに限定する。",
    `本文の配色は primary=${colors.primary} / primaryDark=${colors.primaryDark} / accent=${colors.accent} を主軸にする。`,
    `見出しと本文のフォントは header=${fonts.header} / body=${fonts.body} を守る。`,
    `文字サイズは title=${fontScale.title}pt / heading=${fontScale.heading}pt / body=${fontScale.body}pt / caption=${fontScale.caption}pt を基準にする。`,
    `余白は sectionGap=${spacing.sectionGap}inch / blockGap=${spacing.blockGap}inch を下回らないように保つ。`,
    "強調色は 1 スライドあたり 1〜2 箇所に留め、情報整理は構造で解決する。",
    "本文量が多すぎる場合は無理に詰め込まず、要約するか複数スライドへ分割する。",
  ];
}

function buildBodyRecipes({ density }) {
  const maxBodyItems = density === "dense" ? 5 : density === "minimal" ? 3 : 4;
  return {
    title: {
      recommendedStructure: "fixed cover + title/subtitle replacement only",
      maxBodyItems: 0,
      visualDirection: "表紙面は本文を増やさず、タイトルと副題だけを差し替える。",
      emphasisRule: "強調は cover 側の既存装飾に任せる。",
    },
    "general-content": {
      recommendedStructure: "headline + lead + 3 to 4 key points",
      maxBodyItems,
      visualDirection: "左にメッセージ、右に小さな図版かアイコンを 1 つ置く。",
      emphasisRule: "強調したい語だけ primary か accent を使う。",
    },
    "content-heavy": {
      recommendedStructure: "headline + grouped bullets + short takeaway",
      maxBodyItems: maxBodyItems + 1,
      visualDirection: "段落を詰め込みすぎず、2 つまでの情報グループに分ける。",
      emphasisRule: "見出しで情報を分節し、色での差別化は最小限にする。",
    },
    "cards-or-grid": {
      recommendedStructure: "headline + 3 to 4 cards with one-line captions",
      maxBodyItems,
      visualDirection: "カードは同じ幅で揃え、各カードの文字量は短く保つ。",
      emphasisRule: "カード見出しだけを太字か accent 色で強調する。",
    },
    "image-plus-text": {
      recommendedStructure: "headline + short lead + supporting points + one visual",
      maxBodyItems,
      visualDirection: "片側に図版、反対側に 3 つ前後の要点を置く。",
      emphasisRule: "画像が主役なので色による強調は控えめにする。",
    },
    stats: {
      recommendedStructure: "headline number + 2 to 4 supporting stats + short interpretation",
      maxBodyItems: density === "dense" ? 4 : 3,
      visualDirection: "数字を大きく、説明を短く。統計はカードか縦並びで整理する。",
      emphasisRule: "最重要の数値だけ primary または accent を使う。",
    },
    timeline: {
      recommendedStructure: "headline + 3 to 5 sequential steps + next action",
      maxBodyItems: density === "dense" ? 5 : 4,
      visualDirection: "流れが一目で読めるように左から右、または上から下に並べる。",
      emphasisRule: "現在地や重要な節目だけを強調色で示す。",
    },
    agenda: {
      recommendedStructure: "headline + agenda list + short expectation note",
      maxBodyItems: density === "dense" ? 6 : 5,
      visualDirection: "各項目は短く揃え、番号やドットで読み順を明確にする。",
      emphasisRule: "番号や区切り線だけを軽く強調する。",
    },
    compare: {
      recommendedStructure: "headline + 2-column comparison + summary row",
      maxBodyItems: density === "dense" ? 4 : 3,
      visualDirection: "左右で情報量を揃え、軸ラベルを先に明示する。",
      emphasisRule: "優位差や結論だけを accent で示す。",
    },
    "section-or-message": {
      recommendedStructure: "short headline + one message + optional subline",
      maxBodyItems: 2,
      visualDirection: "情報量は増やさず、セクション転換のメッセージに徹する。",
      emphasisRule: "色より余白で印象を作る。",
    },
    closing: {
      recommendedStructure: "closing message + CTA or next step",
      maxBodyItems: 2,
      visualDirection: "終わりの一言が目立つように中央寄せか大きめの余白を使う。",
      emphasisRule: "最後の CTA だけを強調する。",
    },
  };
}

function normalizeHex(value) {
  if (!value || typeof value !== "string") return null;
  return value.replace(/^#/, "").trim().toUpperCase();
}

function unique(values) {
  return Array.from(new Set(values));
}

function bboxBottom(bbox) {
  if (!bbox) return 0;
  return Number(bbox.y || 0) + Number(bbox.h || 0);
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function round(value) {
  return Math.round(Number(value) * 1000) / 1000;
}

module.exports = {
  buildDesignSpec,
  toMarkdown,
};
