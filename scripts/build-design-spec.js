#!/usr/bin/env node

const fs = require("fs");
const path = require("path");
const { buildDesignSpec, toMarkdown } = require("../lib/design-spec");

const ROOT = path.resolve(__dirname, "..");

function main() {
  const args = parseArgs(process.argv.slice(2));
  const company = args.company || args.c;

  if (!company) {
    console.error("使い方: node scripts/build-design-spec.js --company <name>");
    process.exit(1);
  }

  const refDir = path.join(ROOT, "references", company);
  const configPath = path.join(refDir, "config.json");
  const designPath = path.join(refDir, "design.json");
  const brandPath = path.join(refDir, "brand.json");

  if (!fs.existsSync(configPath) || !fs.existsSync(designPath) || !fs.existsSync(brandPath)) {
    console.error(`[ERROR] design-spec に必要なファイルが不足しています: references/${company}/`);
    console.error("  必要: config.json / design.json / brand.json");
    console.error(`  先に node workflow.js analyze --company ${company} を実行してください。`);
    process.exit(1);
  }

  const config = JSON.parse(fs.readFileSync(configPath, "utf8"));
  const design = JSON.parse(fs.readFileSync(designPath, "utf8"));
  const brand = JSON.parse(fs.readFileSync(brandPath, "utf8"));
  const spec = buildDesignSpec({ company, config, design, brand });
  const md = toMarkdown(spec);
  const jsonPath = path.join(refDir, "design-spec.json");
  const mdPath = path.join(refDir, "design-spec.md");

  fs.writeFileSync(jsonPath, JSON.stringify(spec, null, 2) + "\n", "utf8");
  fs.writeFileSync(mdPath, md + "\n", "utf8");

  console.log(`✓ デザイン仕様書JSONを保存: references/${company}/design-spec.json`);
  console.log(`✓ デザイン仕様書Markdownを保存: references/${company}/design-spec.md`);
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
