#!/usr/bin/env node
/**
 * refine-company-skill.js
 *
 * 調整済みPPTXを保存し、解析結果と company skill を更新する。
 */

const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..", "..");

function main() {
  const args = parseArgs(process.argv.slice(2));
  const company = args.company || args.c;
  const adjusted = args._[0];

  if (!company || !adjusted) {
    console.error("使い方: node scripts/company-skill/refine-company-skill.js <adjusted.pptx> --company <name> [--before original.pptx]");
    process.exit(1);
  }

  const adjustedPath = path.resolve(adjusted);
  if (!fs.existsSync(adjustedPath)) {
    console.error(`[ERROR] ファイルが見つかりません: ${adjusted}`);
    process.exit(1);
  }

  const skillDir = path.join(ROOT, ".claude", "skills", `pptx-${company}`);
  const skillMdPath = path.join(skillDir, "SKILL.md");
  const layoutDir = path.join(ROOT, "references", company);
  const refinementsDir = path.join(layoutDir, "refinements");
  fs.mkdirSync(refinementsDir, { recursive: true });

  if (!fs.existsSync(skillMdPath)) {
    console.error(`[ERROR] 自社 skill が見つかりません: .claude/skills/pptx-${company}/SKILL.md`);
    console.error(`先に init-skill を実行してください: node workflow.js init-skill references/${company}/reference.pptx --company ${company}`);
    process.exit(1);
  }

  const existingVersions = fs.readdirSync(refinementsDir)
    .filter(name => /^v\d+\.pptx$/.test(name))
    .map(name => Number(name.match(/^v(\d+)\.pptx$/)[1]));
  const latestVersion = existingVersions.length > 0 ? Math.max(...existingVersions) : 0;
  const nextVersion = latestVersion + 1;
  const versionLabel = `v${nextVersion}`;
  const savedPptxPath = path.join(refinementsDir, `${versionLabel}.pptx`);
  const diffJsonPath = path.join(refinementsDir, `${versionLabel}-diff.json`);
  const today = new Date().toISOString().slice(0, 10);
  const previousLog = fs.existsSync(skillMdPath) ? extractRefinementLog(fs.readFileSync(skillMdPath, "utf8")) : "";

  let beforePath = args.before ? path.resolve(args.before) : null;
  if (!beforePath) {
    const lastRefinement = latestVersion > 0 ? path.join(refinementsDir, `v${latestVersion}.pptx`) : null;
    const reference = path.join(layoutDir, "reference.pptx");
    if (lastRefinement && fs.existsSync(lastRefinement)) beforePath = lastRefinement;
    else if (fs.existsSync(reference)) beforePath = reference;
  }

  console.log(`\n=======================================================`);
  console.log(` refine-skill: ${company} (${versionLabel})`);
  console.log(`=======================================================`);

  fs.copyFileSync(adjustedPath, savedPptxPath);
  console.log(`✓ 保存: references/${company}/refinements/${versionLabel}.pptx`);

  let diffResult = null;
  if (beforePath && fs.existsSync(beforePath)) {
    const diffScript = path.join(ROOT, "scripts", "pptx-diff.py");
    const diffRun = spawnSync("python3", [diffScript, beforePath, adjustedPath, "--output", diffJsonPath], {
      cwd: ROOT,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    if (diffRun.status === 0 && fs.existsSync(diffJsonPath)) {
      diffResult = JSON.parse(fs.readFileSync(diffJsonPath, "utf8"));
      console.log(`✓ 差分抽出: ${diffResult.summary.total_changes} 件`);
    } else {
      console.warn("⚠ 差分抽出に失敗しました。差分ルールの追記はスキップします。");
    }
  } else {
    console.warn("⚠ 比較元が見つからないため、差分抽出をスキップします。");
  }

  rerunAnalyzeSuite(adjustedPath, company);
  rewriteSkill(company, savedPptxPath);
  restoreRefinementLog(skillMdPath, previousLog);
  appendRefinementLog(skillMdPath, {
    versionLabel,
    today,
    savedPptxPath,
    beforePath,
    diffResult,
  });

  console.log(`✓ company skill 更新: .claude/skills/pptx-${company}/SKILL.md`);
}

function rerunAnalyzeSuite(pptxPath, company) {
  const layoutDir = path.join(ROOT, "references", company);
  const referencesDir = path.join(layoutDir, "references");
  const referenceInputs = [];
  if (fs.existsSync(referencesDir)) {
    for (const file of fs.readdirSync(referencesDir)) {
      if (file.toLowerCase().endsWith(".pptx")) {
        referenceInputs.push(path.join(referencesDir, file));
      }
    }
  }
  if (!referenceInputs.includes(pptxPath)) {
    referenceInputs.push(pptxPath);
  }

  const suite = [
    ["extract-layout.py", [pptxPath, "--company", company]],
    ["extract-design.py", [pptxPath, "--company", company]],
    ["extract-slide-catalog.py", [pptxPath, "--company", company]],
    ["extract-slide-pattern-bank.py", [...referenceInputs, "--company", company]],
    ["extract-fixed-slides.py", [pptxPath, "--company", company]],
    ["extract-brand.py", ["--company", company]],
  ];
  for (const [scriptName, scriptArgs] of suite) {
    const script = path.join(ROOT, "scripts", scriptName);
    const run = spawnSync("python3", [script, ...scriptArgs], {
      cwd: ROOT,
      encoding: "utf8",
      stdio: "inherit",
    });
    if (run.status !== 0) {
      throw new Error(`${scriptName} の再実行に失敗しました`);
    }
  }

  const designSpecRun = spawnSync("node", [
    path.join(ROOT, "scripts", "build-design-spec.js"),
    "--company", company,
  ], {
    cwd: ROOT,
    encoding: "utf8",
    stdio: "inherit",
  });
  if (designSpecRun.status !== 0) {
    throw new Error("build-design-spec.js の再実行に失敗しました");
  }
}

function rewriteSkill(company, sourcePath) {
  const initScript = path.join(ROOT, "scripts", "company-skill", "init-company-skill.js");
  const run = spawnSync("node", [initScript, "--company", company, "--source", sourcePath, "--update"], {
    cwd: ROOT,
    encoding: "utf8",
    stdio: "inherit",
  });
  if (run.status !== 0) {
    throw new Error("company skill の再生成に失敗しました");
  }
}

function appendRefinementLog(skillMdPath, { versionLabel, today, savedPptxPath, beforePath, diffResult }) {
  let skillMd = fs.readFileSync(skillMdPath, "utf8");
  const marker = "\n---\n\nBase references:";
  const logLines = [
    "",
    `## Refinement Log`,
    "",
    `### ${versionLabel} (${today})`,
    `- Saved PPTX: \`${path.relative(ROOT, savedPptxPath)}\``,
    `- Compared against: \`${beforePath ? path.relative(ROOT, beforePath) : "なし"}\``,
  ];

  if (diffResult) {
    logLines.push(`- Total changes: ${diffResult.summary.total_changes}`);
    const notable = diffResult.all_changes
      .filter(change => change.type !== "text")
      .slice(0, 8);
    if (notable.length > 0) {
      logLines.push("- Notable changes:");
      notable.forEach(change => logLines.push(`  - ${change.desc}`));
    }
  } else {
    logLines.push("- Diff extraction: skipped");
  }

  const block = logLines.join("\n");
  if (skillMd.includes("## Refinement Log")) {
    skillMd = skillMd.replace("## Refinement Log", `${block}\n\n## Refinement Log`);
  } else if (skillMd.includes(marker)) {
    skillMd = skillMd.replace(marker, `\n${block}${marker}`);
  } else {
    skillMd += `\n${block}\n`;
  }
  fs.writeFileSync(skillMdPath, skillMd, "utf8");
}

function extractRefinementLog(skillMd) {
  const start = skillMd.indexOf("## Refinement Log");
  const end = skillMd.indexOf("\n---\n\nBase references:");
  if (start === -1 || end === -1 || end <= start) return "";
  return skillMd.slice(start, end).trim();
}

function restoreRefinementLog(skillMdPath, previousLog) {
  if (!previousLog) return;
  let skillMd = fs.readFileSync(skillMdPath, "utf8");
  const marker = "\n---\n\nBase references:";
  if (!skillMd.includes(marker) || skillMd.includes("## Refinement Log")) return;
  skillMd = skillMd.replace(marker, `\n\n${previousLog}${marker}`);
  fs.writeFileSync(skillMdPath, skillMd, "utf8");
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
