#!/usr/bin/env node
/**
 * build-edit-instructions.js
 *
 * 内容ブリーフと design-spec.json から、
 * 表紙・ヘッダーは過去スライドをそのまま流用しつつ、
 * 本文は AI が design-spec を見ながら生成するための
 * 編集指示JSON / Markdown を生成する。
 */

const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");

function main() {
  const args = parseArgs(process.argv.slice(2));
  const briefArg = args._[0];
  const company = args.company || args.c;

  if (!briefArg || !company) {
    console.error("使い方: node scripts/build-edit-instructions.js <brief.json|brief.js> --company <name> [--output plans/x.json]");
    process.exit(1);
  }

  const briefPath = path.resolve(briefArg);
  if (!fs.existsSync(briefPath)) {
    console.error(`[ERROR] 内容ブリーフが見つかりません: ${briefArg}`);
    process.exit(1);
  }

  const designSpecPath = path.join(ROOT, "references", company, "design-spec.json");
  const brandPath = path.join(ROOT, "references", company, "brand.json");
  const iconCatalogPath = path.join(ROOT, ".claude", "skills", "pptx", "isome-catalog.md");

  if (!fs.existsSync(designSpecPath)) {
    console.error(`[ERROR] design-spec が見つかりません: references/${company}/design-spec.json`);
    console.error(`先に node workflow.js analyze --company ${company} を実行してください。`);
    process.exit(1);
  }

  const brief = loadBrief(briefPath);
  const designSpec = JSON.parse(fs.readFileSync(designSpecPath, "utf8"));
  const brand = fs.existsSync(brandPath) ? JSON.parse(fs.readFileSync(brandPath, "utf8")) : {};
  const iconCatalog = fs.existsSync(iconCatalogPath) ? loadIconCatalog(iconCatalogPath) : {};
  const plan = buildPlan({ company, briefPath, brief, designSpec, brand, iconCatalog });

  const briefBase = path.basename(briefPath).replace(/\.(json|js)$/i, "");
  const defaultBase = briefBase.startsWith(`${company}-`) ? briefBase : `${company}-${briefBase}`;
  const outputPath = args.output
    ? path.resolve(args.output)
    : path.join(ROOT, "plans", `${defaultBase}-edit-plan.json`);
  const markdownPath = outputPath.replace(/\.json$/i, ".md");

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, JSON.stringify(plan, null, 2) + "\n", "utf8");
  fs.writeFileSync(markdownPath, toMarkdown(plan) + "\n", "utf8");

  console.log(`✓ 編集指示JSONを保存: ${path.relative(ROOT, outputPath)}`);
  console.log(`✓ 編集指示Markdownを保存: ${path.relative(ROOT, markdownPath)}`);
  console.log("\n次に行うこと:");
  console.log(`  1. 使用スキル: pptx`);
  console.log(`  2. ${path.relative(ROOT, markdownPath)} を開いて固定流用ルールと body blueprint を確認`);
  console.log(`  3. node workflow.js build-deck ${path.relative(ROOT, outputPath)}`);
  console.log(`     表紙は fixed-slides/title.xml、本文は content-tpl.xml の上部ヘッダー帯だけを固定流用し、本文だけを design-spec ベースで新規生成`);
}

function loadBrief(briefPath) {
  if (briefPath.endsWith(".json")) {
    return JSON.parse(fs.readFileSync(briefPath, "utf8"));
  }
  if (briefPath.endsWith(".js")) {
    delete require.cache[require.resolve(briefPath)];
    return JSON.parse(JSON.stringify(require(briefPath)));
  }
  throw new Error("内容ブリーフは .json または .js を指定してください");
}

function buildPlan({ company, briefPath, brief, designSpec, brand, iconCatalog }) {
  const hasPlaceholders = JSON.stringify(brief).includes("【");
  const slides = (brief.slides || []).map((slide, index) => {
    const requestedUseCase = normalizeUseCase(slide.useCase || slide.requestedUseCase || "general-content");
    const content = slide.content || {};
    const contentProfile = summarizeContent(content);
    const recipe = selectBodyRecipe(designSpec.bodyRecipes || {}, requestedUseCase, contentProfile);
    const surfaceMode = inferSurfaceMode(requestedUseCase, brand);
    const iconRecommendation = surfaceMode.type === "fixed-cover-exact-reuse"
      ? null
      : recommendIcon(slide, requestedUseCase, iconCatalog, designSpec);
    const bodyBlocks = buildBodyBlocks(content, recipe);

    return {
      index: index + 1,
      requestedUseCase,
      title: content.title || slide.title || null,
      surfaceMode,
      narrativeGoal: buildNarrativeGoal(slide, requestedUseCase, contentProfile),
      bodyBlueprint: {
        useCase: requestedUseCase,
        recommendedStructure: recipe.recommendedStructure,
        maxBodyItems: recipe.maxBodyItems,
        visualDirection: recipe.visualDirection,
        emphasisRule: recipe.emphasisRule,
      },
      contentProfile,
      bodyBlocks,
      designGuards: buildDesignGuards(designSpec, surfaceMode),
      iconRecommendation,
      editHints: buildEditHints({
        requestedUseCase,
        recipe,
        contentProfile,
        surfaceMode,
        designSpec,
        iconRecommendation,
      }),
    };
  });

  return {
    version: 2,
    company,
    sourceBrief: path.relative(ROOT, briefPath),
    companySkill: "pptx",
    referencePptx: designSpec.referencePptx,
    designSpec: `references/${company}/design-spec.json`,
    generatedAt: new Date().toISOString(),
    briefStatus: brief.briefStatus || "filled",
    contentStatus: hasPlaceholders ? "draft-with-placeholders" : "ready-for-editing",
    fixedReuse: designSpec.preservationRules,
    designSystem: {
      colors: designSpec.designTokens.colors,
      fonts: designSpec.designTokens.fonts,
      fontScale: designSpec.designTokens.fontScale,
      spacing: designSpec.designTokens.spacing,
      density: designSpec.designTokens.density,
      placements: designSpec.placements,
      bodyGenerationRules: designSpec.bodyGenerationRules,
    },
    slides,
    globalInstructions: [
      `使用スキル: pptx`,
      hasPlaceholders
        ? "この plan は未入力プレースホルダーを含む仮計画です。本文コピーではなく、実案件の内容が入った時点で body を書き起こしてください。"
        : "この plan は実案件の内容が入った編集計画です。",
      `参照する design-spec: references/${company}/design-spec.json`,
      "表紙は過去スライドの cover をそのまま使い、差し替えるのはタイトル・副題などのテキストだけにする",
      "各コンテンツスライドの上部ヘッダー帯は過去スライドの header をそのまま使い、ロゴ・ブランド帯・ページ番号を壊さない",
      "本文は参考スライドの本文を複製せず、brief と design-spec から新規に組み立てる",
      "配色・フォントは design-spec を守り、案件ごとの情報設計と表現だけを Claude が最適化する",
      "1スライド1メッセージを優先し、情報が多すぎる場合は要約または分割する",
      "短い見出し・ラベル・ボタン風テキストは 2 行折り返しを避け、必要なら縮小を優先する",
      "icon は必要な場合のみ 1 つに絞り、本文より目立たせすぎない",
      "編集後は qa と refine-skill で学習ループへ戻す",
    ],
  };
}

function normalizeUseCase(value) {
  const allowed = new Set([
    "title",
    "general-content",
    "content-heavy",
    "cards-or-grid",
    "image-plus-text",
    "stats",
    "timeline",
    "agenda",
    "compare",
    "section-or-message",
    "closing",
  ]);
  return allowed.has(value) ? value : "general-content";
}

function summarizeContent(content) {
  const bullets = normalizeList(content.bullets || content.items);
  const stats = normalizeList(content.stats).map(item => [item.value, item.label].filter(Boolean).join(" "));
  const steps = normalizeList(content.steps).map(item => [item.label, item.description].filter(Boolean).join(": "));
  const columns = normalizeList(content.columns || content.cols).flatMap(col => {
    const header = col.title ? [col.title] : [];
    return header.concat(normalizeList(col.bullets));
  });
  const paragraphs = normalizeList(content.paragraphs || content.sections);
  const allBodyItems = bullets.concat(stats, steps, columns, paragraphs);

  return {
    titleLength: (content.title || "").length,
    subtitleLength: (content.subtitle || "").length,
    bodyItemCount: allBodyItems.length,
    hasImage: Boolean(content.image || content.imagePrompt),
    hasStats: stats.length > 0,
    hasTimeline: steps.length > 0,
    hasColumns: normalizeList(content.columns || content.cols).length >= 2,
    keywords: extractKeywords(content),
    bodyPreview: allBodyItems.slice(0, 6),
  };
}

function extractKeywords(content) {
  const joined = JSON.stringify(content);
  return joined
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 50);
}

function selectBodyRecipe(recipes, requestedUseCase, profile) {
  if (recipes[requestedUseCase]) return recipes[requestedUseCase];
  if (profile.hasStats && recipes.stats) return recipes.stats;
  if (profile.hasTimeline && recipes.timeline) return recipes.timeline;
  if (profile.hasColumns && recipes.compare) return recipes.compare;
  return recipes["general-content"] || {
    recommendedStructure: "headline + lead + key points",
    maxBodyItems: 4,
    visualDirection: "本文を左揃えで整理し、必要なら小さな視覚要素を 1 つ添える。",
    emphasisRule: "重要語だけを控えめに強調する。",
  };
}

function inferSurfaceMode(requestedUseCase, brand) {
  if (requestedUseCase === "title" && brand.fixedSlides?.title?.xmlFile) {
    return {
      type: "fixed-cover-exact-reuse",
      source: brand.fixedSlides.title.xmlFile,
    };
  }
  return {
    type: "fixed-header-exact-reuse",
    source: brand.fixedSlides?.["content-tpl"]?.xmlFile || `references/${brand.company || "default"}/fixed-slides/content-tpl.xml`,
  };
}

function buildNarrativeGoal(slide, requestedUseCase, profile) {
  if (requestedUseCase === "title") return "資料全体のテーマが一目で伝わる表紙にする。";
  if (requestedUseCase === "stats") return "重要な数値と意味づけを短時間で理解できる本文にする。";
  if (requestedUseCase === "timeline") return "流れと節目が迷わず追える本文構成にする。";
  if (requestedUseCase === "compare") return "比較軸と結論が一目で分かる本文にする。";
  if (requestedUseCase === "agenda") return "読み順が明快な議題一覧にする。";
  if (requestedUseCase === "section-or-message") return "章の切り替わりが分かる短いメッセージスライドにする。";
  if (requestedUseCase === "closing") return "最後に伝えたい一言と次アクションを明確にする。";
  if (profile.hasImage) return "本文メッセージと視覚要素の役割がぶつからない構成にする。";
  return "本文の主張と根拠が短時間で読める構成にする。";
}

function buildBodyBlocks(content, recipe) {
  const bullets = normalizeList(content.bullets || content.items).map(formatValue);
  const stats = normalizeList(content.stats).map(formatStat);
  const steps = normalizeList(content.steps).map(formatStep);
  const columns = normalizeList(content.columns || content.cols).map(formatColumn);
  const paragraphs = normalizeList(content.paragraphs || content.sections).map(formatParagraph);
  const maxItems = recipe.maxBodyItems || 4;
  const overflow = bullets.concat(stats, steps, paragraphs).slice(maxItems);

  return {
    headline: compact([content.title || null]).slice(0, 1),
    lead: compact([content.subtitle || null, content.lead || null]).slice(0, 1),
    keyPoints: bullets.slice(0, maxItems),
    stats: stats.slice(0, Math.min(maxItems, 4)),
    steps: steps.slice(0, Math.min(maxItems, 5)),
    columns: columns.slice(0, 2),
    paragraphs: paragraphs.slice(0, Math.min(maxItems, 3)),
    note: compact([content.footerNote || content.takeaway || content.cta || null]).slice(0, 1),
    overflow,
  };
}

function buildDesignGuards(designSpec, surfaceMode) {
  return {
    coverExactReuse: surfaceMode.type === "fixed-cover-exact-reuse",
    headerExactReuse: surfaceMode.type === "fixed-header-exact-reuse",
    preserveBrandMark: Boolean(designSpec.placements.brandMark),
    preservePageNumber: Boolean(designSpec.placements.pageNumber),
    contentArea: designSpec.placements.contentArea,
    allowedColors: designSpec.designTokens.colors,
    allowedFonts: designSpec.designTokens.fonts,
  };
}

function buildEditHints({ requestedUseCase, recipe, contentProfile, surfaceMode, designSpec, iconRecommendation }) {
  const hints = [];
  if (surfaceMode.type === "fixed-cover-exact-reuse") {
    hints.push(`表紙は ${surfaceMode.source} を土台にし、案件固有テキストだけを差し替える。`);
  } else {
    hints.push(`本文スライドは ${surfaceMode.source} のヘッダー帯をそのまま流用し、content area だけを編集する。`);
  }
  hints.push(`本文構成は「${recipe.recommendedStructure}」を基準にし、配色と余白は design-spec を守る。`);
  if (contentProfile.bodyItemCount > (recipe.maxBodyItems || 4)) {
    hints.push("本文量が多いため、要約するか複数スライドへ分ける前提で調整する。");
  }
  if (requestedUseCase === "stats") {
    hints.push("数値は大きく、説明は短く。数字より説明文が目立たないようにする。");
  }
  if (requestedUseCase === "timeline") {
    hints.push("時系列は読み順が崩れないように並べ、節目だけを強調色で示す。");
  }
  if (requestedUseCase === "compare") {
    hints.push("比較軸のラベルを先に見せ、左右の情報量を揃える。");
  }
  if (iconRecommendation) {
    hints.push(`icon は ${iconRecommendation.label} を候補にし、${iconRecommendation.placement.x}, ${iconRecommendation.placement.y} 付近に 1 つだけ置く。`);
  }
  hints.push("参考スライドの本文レイアウトや文言をそのまま真似せず、brief の内容から再構成する。");
  hints.push("brand mark / page number / header band は削除や再描画をしない。");
  return hints;
}

function loadIconCatalog(iconCatalogPath) {
  const md = fs.readFileSync(iconCatalogPath, "utf8");
  const sections = {};
  let current = null;
  for (const line of md.split(/\r?\n/)) {
    const heading = line.match(/^##\s+(.+)$/);
    if (heading) {
      current = heading[1].trim();
      sections[current] = [];
      continue;
    }
    const row = line.match(/^\|\s*([^|]+?)\s*\|\s*(https:\/\/[^|]+?)\s*\|$/);
    if (current && row) {
      sections[current].push({ label: row[1].trim(), url: row[2].trim() });
    }
  }
  return sections;
}

function recommendIcon(slide, requestedUseCase, iconCatalog, designSpec) {
  const joined = JSON.stringify(slide.content || {}).toLowerCase();
  const rules = [
    { test: /(ai|生成ai|chatgpt|llm|人工知能)/, section: "AI・人工知能" },
    { test: /(dx|定着|デジタル|変革)/, section: "DX・デジタル変革" },
    { test: /(kpi|成果|目標|指標|達成)/, section: "KPI・成果・目標" },
    { test: /(ロードマップ|timeline|進捗|プロジェクト|タスク)/, section: "タスク・プロジェクト管理" },
    { test: /(分析|可視化|グラフ|データ)/, section: "データ・分析・グラフ" },
    { test: /(仕組み|自動化|連携|運用)/, section: "仕組み・プロセス・歯車" },
    { test: /(課題|悩み|検討|要件)/, section: "検討・考え中" },
    { test: /(会議|ヒアリング|サポート|相談)/, section: "オンライン・コミュニケーション" },
  ];
  const matched = rules.find(rule => rule.test.test(joined));
  const section = matched?.section || (requestedUseCase === "timeline" ? "タスク・プロジェクト管理" : "DX・デジタル変革");
  const options = iconCatalog[section] || [];
  if (options.length === 0) return null;

  const placement = requestedUseCase === "compare"
    ? designSpec.placements.fallbackIconLeft
    : designSpec.placements.fallbackIconRight;

  return {
    section,
    label: options[0].label,
    url: options[0].url,
    placement,
  };
}

function toMarkdown(plan) {
  const lines = [
    "# Edit Instruction Plan",
    "",
    `- Company: ${plan.company}`,
    `- Company skill: ${plan.companySkill}`,
    `- Source brief: ${plan.sourceBrief}`,
    `- Reference PPTX: ${plan.referencePptx}`,
    `- Design spec: ${plan.designSpec}`,
    `- Brief status: ${plan.briefStatus}`,
    `- Content status: ${plan.contentStatus}`,
    "",
    "## Global Instructions",
    "",
  ];

  for (const item of plan.globalInstructions) lines.push(`- ${item}`);

  lines.push("", "## Fixed Reuse", "");
  lines.push(`- Cover: ${JSON.stringify(plan.fixedReuse.cover)}`);
  lines.push(`- Content header: ${JSON.stringify(plan.fixedReuse.contentHeader)}`);
  lines.push(`- Content body: ${JSON.stringify(plan.fixedReuse.contentBody)}`);

  lines.push("", "## Design System", "");
  lines.push(`- Colors: ${JSON.stringify(plan.designSystem.colors)}`);
  lines.push(`- Fonts: ${JSON.stringify(plan.designSystem.fonts)}`);
  lines.push(`- Font scale: ${JSON.stringify(plan.designSystem.fontScale)}`);
  lines.push(`- Spacing: ${JSON.stringify(plan.designSystem.spacing)}`);
  lines.push(`- Density: ${plan.designSystem.density}`);
  lines.push(`- Content area: ${JSON.stringify(plan.designSystem.placements.contentArea)}`);
  lines.push(`- Brand mark placement: ${JSON.stringify(plan.designSystem.placements.brandMark)}`);
  lines.push(`- Page number placement: ${JSON.stringify(plan.designSystem.placements.pageNumber)}`);
  lines.push(`- Header band placement: ${JSON.stringify(plan.designSystem.placements.headerBand)}`);
  lines.push(`- Icon fallback right: ${JSON.stringify(plan.designSystem.placements.fallbackIconRight)}`);
  lines.push(`- Icon fallback left: ${JSON.stringify(plan.designSystem.placements.fallbackIconLeft)}`);
  for (const item of plan.designSystem.bodyGenerationRules || []) {
    lines.push(`- Principle: ${item}`);
  }

  lines.push("", "## Slides", "");
  for (const slide of plan.slides) {
    lines.push(`### Slide ${slide.index}: ${slide.requestedUseCase}`);
    lines.push("");
    lines.push(`- Surface mode: ${JSON.stringify(slide.surfaceMode)}`);
    lines.push(`- Narrative goal: ${slide.narrativeGoal}`);
    lines.push(`- Blueprint: ${JSON.stringify(slide.bodyBlueprint)}`);
    if (slide.bodyBlocks.headline.length > 0) lines.push(`- Headline: ${slide.bodyBlocks.headline.join(" / ")}`);
    if (slide.bodyBlocks.lead.length > 0) lines.push(`- Lead: ${slide.bodyBlocks.lead.join(" / ")}`);
    if (slide.bodyBlocks.keyPoints.length > 0) lines.push(`- Key points: ${slide.bodyBlocks.keyPoints.join(" | ")}`);
    if (slide.bodyBlocks.stats.length > 0) lines.push(`- Stats: ${slide.bodyBlocks.stats.join(" | ")}`);
    if (slide.bodyBlocks.steps.length > 0) lines.push(`- Steps: ${slide.bodyBlocks.steps.join(" | ")}`);
    if (slide.bodyBlocks.columns.length > 0) lines.push(`- Columns: ${slide.bodyBlocks.columns.join(" | ")}`);
    if (slide.bodyBlocks.paragraphs.length > 0) lines.push(`- Paragraphs: ${slide.bodyBlocks.paragraphs.join(" | ")}`);
    if (slide.bodyBlocks.note.length > 0) lines.push(`- Note: ${slide.bodyBlocks.note.join(" / ")}`);
    if (slide.bodyBlocks.overflow.length > 0) lines.push(`- Overflow: ${slide.bodyBlocks.overflow.join(" | ")}`);
    lines.push(`- Guards: ${JSON.stringify(slide.designGuards)}`);
    if (slide.iconRecommendation) {
      lines.push(`- Icon: ${slide.iconRecommendation.label} / ${slide.iconRecommendation.url}`);
      lines.push(`- Icon placement: ${JSON.stringify(slide.iconRecommendation.placement)}`);
    }
    for (const hint of slide.editHints) lines.push(`- Hint: ${hint}`);
    lines.push("");
  }

  return lines.join("\n");
}

function formatValue(item) {
  if (typeof item === "string") return item;
  return [item.title, item.body, item.label, item.description].filter(Boolean).join(": ");
}

function formatStat(item) {
  if (typeof item === "string") return item;
  return [item.value, item.label, item.note].filter(Boolean).join(" | ");
}

function formatStep(item) {
  if (typeof item === "string") return item;
  return [item.label, item.description].filter(Boolean).join(": ");
}

function formatColumn(item) {
  if (typeof item === "string") return item;
  return [item.title, ...normalizeList(item.bullets)].filter(Boolean).join(": ");
}

function formatParagraph(item) {
  if (typeof item === "string") return item;
  return [item.title, item.body].filter(Boolean).join(": ");
}

function normalizeList(value) {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
}

function compact(values) {
  return values.filter(Boolean);
}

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
    } else if (arg.startsWith("-") && arg.length === 2) {
      const key = arg.slice(1);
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

main();
