#!/usr/bin/env node
/**
 * init-company-skill.js
 *
 * 解析済みの references/{company}/ を元に、自社専用 pptx skill を初期化する。
 *
 * 処理内容:
 *   1. base skill を .claude/skills/pptx-{company}/ にコピー
 *   2. config / design-spec / slide catalog を読み込む
 *   3. company skill 用 SKILL.md を生成する
 */

const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..", "..");

function main() {
  const args = parseArgs(process.argv.slice(2));
  const company = args.company || args.c;
  const source = args.source || args.s || args._[0];

  if (!company) {
    console.error("使い方: node scripts/company-skill/init-company-skill.js --company <name> [--source reference.pptx]");
    process.exit(1);
  }

  const srcSkillDir = path.join(ROOT, ".claude", "skills", "pptx");
  const destSkillDir = path.join(ROOT, ".claude", "skills", `pptx-${company}`);
  const refDir = path.join(ROOT, "references", company);
  const configPath = path.join(refDir, "config.json");
  const designSpecPath = path.join(refDir, "design-spec.json");
  const designSpecSummaryPath = path.join(refDir, "design-spec.md");
  const designSummaryPath = path.join(refDir, "design-summary.md");
  const catalogSummaryPath = path.join(refDir, "slide-catalog.md");
  const referencePath = source ? path.resolve(source) : path.join(refDir, "reference.pptx");

  if (!fs.existsSync(configPath) || !fs.existsSync(designSpecPath) || !fs.existsSync(designSpecSummaryPath)) {
    console.error(`\n[ERROR] references/${company}/ に skill 作成に必要な解析結果が揃っていません。`);
    console.error("先に analyze を実行してください:");
    console.error(`  node workflow.js analyze <過去スライド.pptx> --company ${company}`);
    process.exit(1);
  }

  if (fs.existsSync(destSkillDir)) {
    console.log(`⚠  .claude/skills/pptx-${company}/ は既に存在します。`);
    if (!args.update && !args.force) {
      console.log("  既存 skill を残す場合は --update、作り直す場合は --force を使ってください。");
      process.exit(0);
    }
    if (args.force) {
      fs.rmSync(destSkillDir, { recursive: true, force: true });
    }
  }

  fs.mkdirSync(destSkillDir, { recursive: true });
  ensureSkillSupportFiles(srcSkillDir, destSkillDir);

  const config = JSON.parse(fs.readFileSync(configPath, "utf8"));
  const designSpec = JSON.parse(fs.readFileSync(designSpecPath, "utf8"));
  const designSpecSummary = fs.readFileSync(designSpecSummaryPath, "utf8").trim();
  const designSummary = fs.existsSync(designSummaryPath) ? fs.readFileSync(designSummaryPath, "utf8").trim() : "";
  const catalogSummary = fs.existsSync(catalogSummaryPath) ? fs.readFileSync(catalogSummaryPath, "utf8").trim() : "";

  const skillMd = generateSkillMd({
    company,
    config,
    designSpec,
    designSpecSummary,
    designSummary,
    catalogSummary,
    referencePath: fs.existsSync(referencePath) ? path.relative(ROOT, referencePath) : null,
  });

  fs.writeFileSync(path.join(destSkillDir, "SKILL.md"), skillMd, "utf8");

  console.log(`\n✓ 自社専用 skill を初期化しました: .claude/skills/pptx-${company}/SKILL.md`);
  console.log("\n次の推奨ステップ:");
  console.log(`  1. cat references/${company}/design-spec.md`);
  console.log(`  2. node workflow.js intake --layout proposal --company ${company}`);
  console.log(`  3. 使用スキル: deck-planner, pptx`);
  console.log(`  4. deck-planner で逆質問し、brief.json を埋める`);
  console.log(`     必要なら雛形: node workflow.js outline --layout proposal --company ${company}`);
  console.log(`  5. node workflow.js create-plan <brief.json> --company ${company}`);
  console.log(`  6. .claude/skills/pptx-${company}/SKILL.md を開き、cover/header固定流用と body blueprint に沿って作成する`);
  console.log(`  7. 微調整後に node workflow.js refine-skill adjusted.pptx --company ${company} --before output/${company}-deck.pptx`);
}

function generateSkillMd({ company, config, designSpec, designSpecSummary, designSummary, catalogSummary, referencePath }) {
  const colors = designSpec.designTokens?.colors || {};
  const fonts = designSpec.designTokens?.fonts || {};
  const fontScale = designSpec.designTokens?.fontScale || {};
  const spacing = designSpec.designTokens?.spacing || {};
  const placements = designSpec.placements || {};
  const bodyRecipes = Object.entries(designSpec.bodyRecipes || {})
    .map(([useCase, recipe]) => {
      return [
        `### ${useCase}`,
        "",
        `- Structure: ${recipe.recommendedStructure}`,
        `- Max body items: ${recipe.maxBodyItems}`,
        `- Visual direction: ${recipe.visualDirection}`,
        `- Emphasis rule: ${recipe.emphasisRule}`,
        "",
      ].join("\n");
    })
    .join("\n");

  const bodyRules = (designSpec.bodyGenerationRules || [])
    .map(rule => `- ${rule}`)
    .join("\n");

  return `---
name: pptx-${company}
description: "${config.name || company} 専用 pptx skill。表紙と上部ヘッダーは過去スライドを固定流用し、本文は design-spec をもとに新規生成する。"
---

# ${config.name || company} 専用 pptx Skill

この skill は base の \`pptx\` を母体にした **company skill** です。
目的は「表紙と上部ヘッダーは過去スライドのデザインをそのまま残しつつ、本文は案件内容に合わせて Claude が最適化して作る」ことです。

## 最重要ルール

- 表紙は \`references/${company}/fixed-slides/title.xml\` を土台にし、レイアウト・装飾・ロゴ・余白はそのまま使う
- 各コンテンツスライドの上部ヘッダー帯は \`references/${company}/fixed-slides/content-tpl.xml\` を土台にし、ブランド帯・ロゴ・ページ番号は壊さない
- 本文は参考スライドの本文を複製しない。必ず \`brief\` と \`references/${company}/design-spec.json\` から書き起こす
- 本文で守るのは主に **配色・フォント** であり、本文レイアウトそのものを過去スライドからコピーする必要はない

## 作業開始時の宣言

作業開始時には必ず以下のように明記する:

- 使用スキル: \`pptx\`
- 使用スキル: \`deck-planner\`, \`pptx\`

## 基本フロー

1. まず \`references/${company}/design-spec.md\` を読む
2. 次に \`plans/*.md\` を読み、各スライドの \`surfaceMode\` / \`bodyBlueprint\` / \`bodyBlocks\` を確認する
3. 表紙は fixed cover、本文スライドは fixed header を使う
4. 本文は \`design-spec\` の配色・フォントを守りながら、brief に合わせて新規に組み立てる
5. \`node workflow.js build-deck <plan.json>\` で最終PPTXを生成する
6. 生成後は必ず QA し、手修正したポイントを \`refine-skill\` で反映する

## 参照ファイル

- Reference directory: \`references/${company}/\`
- Past PPTX archive: \`references/${company}/past-pptx/\`
- Reference PPTX: \`${referencePath || `references/${company}/reference.pptx`}\`
- Design spec JSON: \`references/${company}/design-spec.json\`
- Design spec Markdown: \`references/${company}/design-spec.md\`
- Design summary: \`references/${company}/design-summary.md\`
- Slide catalog: \`references/${company}/slide-catalog.md\`
- Edit plans: \`plans/*.json\`
- Skill-local scripts: \`.claude/skills/pptx-${company}/scripts/\`

## デザイントークン

### Colors

| Role | Hex |
|------|-----|
| primary | \`${colors.primary || "(未設定)"}\` |
| primaryDark | \`${colors.primaryDark || "(未設定)"}\` |
| accent | \`${colors.accent || "(未設定)"}\` |
| text | \`${colors.text || "(未設定)"}\` |
| textMuted | \`${colors.textMuted || "(未設定)"}\` |
| textLight | \`${colors.textLight || "(未設定)"}\` |
| bg | \`${colors.bg || "(未設定)"}\` |

### Fonts

- Header: ${fonts.header || "(未設定)"}
- Body: ${fonts.body || "(未設定)"}

### Font Scale

- Title: ${fontScale.title || "(未設定)"}pt
- Heading: ${fontScale.heading || "(未設定)"}pt
- Subheading: ${fontScale.subheading || "(未設定)"}pt
- Body: ${fontScale.body || "(未設定)"}pt
- Caption: ${fontScale.caption || "(未設定)"}pt

### Spacing / Placements

- Spacing: \`${JSON.stringify(spacing)}\`
- Content area: \`${JSON.stringify(placements.contentArea || null)}\`
- Brand mark: \`${JSON.stringify(placements.brandMark || null)}\`
- Page number: \`${JSON.stringify(placements.pageNumber || null)}\`

## 本文生成ルール

${bodyRules || "- bodyGenerationRules はまだ抽出されていません"}

## Body Recipes

${bodyRecipes || "まだ抽出されていません"}

## デザイン仕様書サマリー

${designSpecSummary}

${designSummary ? `## デザイン分析サマリー\n\n${designSummary}\n` : ""}
${catalogSummary ? `## スライドカタログ\n\n${catalogSummary}\n` : ""}

## 運用ループ

1. 過去PPTXを \`references/${company}/past-pptx/\` に格納する
2. \`node workflow.js analyze --company ${company}\`
3. \`node workflow.js init-skill references/${company}/reference.pptx --company ${company}\`
4. \`node workflow.js intake --layout proposal --company ${company}\`
5. \`deck-planner\` で逆質問し、実案件の内容を \`brief.json\` に反映する
6. \`node workflow.js create-plan <brief.json> --company ${company}\`
7. \`node workflow.js build-deck plans/<plan>.json --output output/${company}-deck.pptx\`
8. plan を見ながら、表紙は fixed cover、本文は fixed header + design-spec-driven body generation で作られていることを確認する
9. \`node workflow.js qa output/${company}-deck.pptx\`
10. 微調整後に \`node workflow.js refine-skill adjusted.pptx --company ${company} --before output/${company}-deck.pptx\`

## 禁止事項

- 参考スライドの本文文言や本文レイアウトをそのまま複製する
- 表紙や上部ヘッダーを pptxgenjs で描き直す
- design-spec を見ずに generic な色や余白へ戻す
- 本文量が多いのに 1 枚へ無理に詰め込む
- root の \`scripts/*.py\` をスライド作成の主経路にする

---

Base references:
- \`.claude/skills/pptx/SKILL.md\`
- \`.claude/skills/pptx/editing.md\`
- \`.claude/skills/pptx/pptxgenjs.md\`
`;
}

function ensureSkillSupportFiles(srcSkillDir, destSkillDir) {
  const copyTargets = [
    "LICENSE.txt",
    "editing.md",
    "pptxgenjs.md",
    "isome-catalog.md",
  ];
  for (const relPath of copyTargets) {
    const src = path.join(srcSkillDir, relPath);
    const dest = path.join(destSkillDir, relPath);
    if (fs.existsSync(src)) fs.copyFileSync(src, dest);
  }

  const srcScriptsDir = path.join(srcSkillDir, "scripts");
  const destScriptsDir = path.join(destSkillDir, "scripts");
  if (fs.existsSync(destScriptsDir)) {
    fs.rmSync(destScriptsDir, { recursive: true, force: true });
  }
  copyDirSync(srcScriptsDir, destScriptsDir);
}

function copyDirSync(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDirSync(srcPath, destPath);
    else fs.copyFileSync(srcPath, destPath);
  }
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
