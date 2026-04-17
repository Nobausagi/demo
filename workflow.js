#!/usr/bin/env node
/**
 * workflow.js - スライド作成ワークフロー統合CLI
 *
 * ─── コアコンセプト ───────────────────────────────────────────
 *
 *  過去PPTXを分析し、その結果を company skill に落として
 *  自社らしいスライドを継続的に量産・改善するための CLI。
 *
 * ─── ワークフロー ────────────────────────────────────────────
 *
 *  1. analyze        過去PPTXを解析し references/<company>/ に以下を生成:
 *                    config.json / design.json / brand.json / design-spec / slide-catalog / slide-pattern-bank
 *                    + past-pptx/ (企業の過去PPTX入力フォルダ)
 *                    + fixed-slides/ (表紙 / 上部ヘッダー参照XML)
 *                    + reference.pptx (参照PPTX保存)
 *  2. create-plan    brief と design-spec から edit plan を作る
 *  3. build-deck     表紙は fixed cover、本文は fixed header + 新規生成bodyで最終PPTXを作る
 *  4. qa             内容確認・サムネイル生成
 *  5. refine-skill   微調整済みPPTXで brand.json を更新
 *
 * ─────────────────────────────────────────────────────────────
 *
 * 使い方:
 *   node workflow.js <command> [options]
 *
 * コマンド一覧:
 *   prepare-company --company <name>
 *   analyze      <ref1.pptx> [ref2.pptx ...] --company <name>
 *   init-skill   <input.pptx> --company <name>
 *   intake       --layout <type> --company <name>
 *   create-plan  <brief.json|brief.js> --company <name>
 *   build-deck   <plan.json> [--output <pptx>]
 *   refine-skill <adjusted.pptx> --company <name> [--before <pptx>]
 *   qa           <output.pptx>
  *   references                                            [一覧表示]
  *   outlines                                             [一覧表示]
 */

const { spawnSync } = require("child_process");
const path = require("path");
const fs = require("fs");

const ROOT = __dirname;

// ─── エントリポイント ──────────────────────────────────────────

function main() {
  const [, , cmd, ...rawArgs] = process.argv;
  const args = parseArgs(rawArgs);

  const commands = {
    "prepare-company": cmdPrepareCompany,
    analyze:          cmdAnalyze,
    "extract-fixed":  cmdExtractFixed,
    "init-skill":     cmdInitSkill,
    intake:           cmdIntake,
    "create-plan":    cmdCreatePlan,
    "build-deck":     cmdBuildDeck,
    "refine-skill":   cmdRefineSkill,
    outline:          cmdOutline,
    qa:               cmdQA,
    references:        cmdListLayouts,
    outlines:         cmdListOutlines,
  };

  if (!cmd || cmd === "--help" || cmd === "-h") {
    printHelp();
    process.exit(0);
  }

  if (!commands[cmd]) {
    console.error(`未知のコマンド: "${cmd}"`);
    printHelp();
    process.exit(1);
  }

  Promise.resolve(commands[cmd](args)).catch(err => {
    console.error(`\n[ERROR] ${err.message}`);
    process.exit(1);
  });
}

// ─── Step 0: prepare-company ─────────────────────────────────

async function cmdPrepareCompany(args) {
  const company = requireArg(args, "company", "--company <name> が必要です");
  const layoutDir = path.join(ROOT, "references", company);
  const existed = fs.existsSync(layoutDir);
  const { pastPptxDir } = ensureCompanyLayoutDirs(company);

  console.log(existed
    ? `\n✓ 企業参照フォルダを確認しました: references/${company}/`
    : `\n✓ 企業参照フォルダを作成しました: references/${company}/`);
  console.log(`✓ 過去PPTX入力フォルダ: references/${company}/past-pptx/`);
  console.log(`\n次に past-pptx/ に企業の過去PPTXをインプットしてください。`);
  console.log(`  保存先: references/${company}/past-pptx/`);
  console.log(`できたら「完了」と回答してください。`);

  if (!fs.existsSync(path.join(pastPptxDir, "README.md"))) {
    console.warn("[WARN] past-pptx/README.md の作成に失敗した可能性があります。フォルダ構成を確認してください。");
  }
}

// ─── Step 1: analyze ──────────────────────────────────────────

async function cmdAnalyze(args) {
  const company = requireArg(args, "company", "--company <name> が必要です");
  const { layoutDir, pastPptxDir, referencesDir } = ensureCompanyLayoutDirs(company);

  const requestedPptxList = args._ || [];
  let pptxPaths = [];

  if (requestedPptxList.length > 0) {
    for (const pptx of requestedPptxList) {
      const resolved = path.resolve(pptx);
      if (!fs.existsSync(resolved)) throw new Error(`ファイルが見つかりません: ${pptx}`);
      pptxPaths.push(archivePptxToDir(resolved, pastPptxDir));
    }
  } else {
    pptxPaths = listPptxFiles(pastPptxDir);
    if (pptxPaths.length === 0) {
      throw new Error(
        `解析対象の .pptx ファイルがありません。\n` +
        `  1. references/${company}/past-pptx/ に過去PPTXを保存する\n` +
        `  2. その後 node workflow.js analyze --company ${company} を実行する\n` +
        `  もしくは node workflow.js analyze ref1.pptx ref2.pptx --company ${company}`
      );
    }
  }

  step(1, "過去スライドを解析し company skill の材料を生成");

  const pptxPath = pptxPaths[0];

  const analysisSteps = [
    {
      label: "ブランド設定",
      script: path.join(ROOT, "scripts", "extract-layout.py"),
      args: [pptxPath, "--company", company],
    },
    {
      label: "デザイン分析",
      script: path.join(ROOT, "scripts", "extract-design.py"),
      args: [pptxPath, "--company", company],
    },
    {
      label: "スライドカタログ",
      script: path.join(ROOT, "scripts", "extract-slide-catalog.py"),
      args: [pptxPath, "--company", company],
    },
    {
      label: "スライドパターンバンク",
      script: path.join(ROOT, "scripts", "extract-slide-pattern-bank.py"),
      args: [...pptxPaths, "--company", company],
    },
  ];

  for (const item of analysisSteps) {
    const result = spawnSync("python3", [item.script, ...item.args], {
      cwd: ROOT,
      encoding: "utf8",
      stdio: "inherit",
    });
    if (result.status !== 0) {
      throw new Error(`${item.label} の生成に失敗しました`);
    }
  }

  const referencePath = path.join(layoutDir, "reference.pptx");
  fs.copyFileSync(pptxPath, referencePath);
  for (const sourcePath of pptxPaths) {
    const targetPath = path.join(referencesDir, path.basename(sourcePath));
    if (path.resolve(sourcePath) !== path.resolve(targetPath)) {
      fs.copyFileSync(sourcePath, targetPath);
    }
  }
  const configAbsPath = path.join(layoutDir, "config.json");
  try {
    const config = JSON.parse(fs.readFileSync(configAbsPath, "utf8"));
    config.sourcePptx = pptxPath;
    config.referencePptxs = pptxPaths;
    config.pastPptxDir = path.join("references", company, "past-pptx");
    config.referenceArchiveDir = path.join("references", company, "references");
    fs.writeFileSync(configAbsPath, JSON.stringify(config, null, 2) + "\n", "utf8");
  } catch (_) {}

  const configPath = path.join("references", company, "config.json");
  const designPath = path.join("references", company, "design.json");
  const catalogPath = path.join("references", company, "slide-catalog.json");
  const patternBankPath = path.join("references", company, "slide-pattern-bank.json");
  console.log(`\n✓ 解析完了: ${configPath}`);
  console.log(`✓ 解析完了: ${designPath}`);
  console.log(`✓ 解析完了: ${catalogPath}`);
  console.log(`✓ 解析完了: ${patternBankPath}`);
  console.log(`✓ 過去PPTX入力フォルダ: references/${company}/past-pptx/`);
  console.log(`✓ 参照PPTX保存: references/${company}/reference.pptx`);
  console.log(`✓ 参照PPTX保存: references/${company}/references/`);

  // ── Step 1b: 固定レイアウトスライドを自動抽出 ──────────────────
  console.log("\n── 固定レイアウトスライドを抽出中 (extract-fixed) ──");
  const extractResult = spawnSync("python3", [
    path.join(ROOT, "scripts", "extract-fixed-slides.py"),
    pptxPath,
    "--company", company,
  ], { cwd: ROOT, encoding: "utf8", stdio: "inherit" });
  if (extractResult.status !== 0) {
    console.warn("[WARN] 固定スライドの抽出に失敗しました。後で手動で実行できます:");
    console.warn(`  node workflow.js extract-fixed references/${company}/reference.pptx --company ${company}`);
  }

  // ── Step 1c: brand.json を生成 ───────────────────────────────
  console.log("\n── ブランド情報を brand.json にまとめ中 ──");
  const brandResult = spawnSync("python3", [
    path.join(ROOT, "scripts", "extract-brand.py"),
    "--company", company,
  ], { cwd: ROOT, encoding: "utf8", stdio: "inherit" });
  if (brandResult.status !== 0) {
    console.warn("[WARN] brand.json の生成に失敗しました");
  }

  // ── Step 1d: design-spec を生成 ─────────────────────────────
  console.log("\n── デザイン仕様書を design-spec にまとめ中 ──");
  const specResult = spawnSync("node", [
    path.join(ROOT, "scripts", "build-design-spec.js"),
    "--company", company,
  ], { cwd: ROOT, encoding: "utf8", stdio: "inherit" });
  if (specResult.status !== 0) {
    console.warn("[WARN] design-spec の生成に失敗しました");
  }

  console.log(`\n✓ 参照フォルダの準備完了: references/${company}/`);
  console.log(`  past-pptx/          ← 企業の過去PPTX入力フォルダ`);
  console.log(`  brand.json          ← スライド作成時に参照するブランド情報`);
  console.log(`  design-spec.json    ← 本文生成時に参照するデザイン仕様書`);
  console.log(`  fixed-slides/       ← 表紙と上部ヘッダーの参照 XML`);
  console.log(`  reference.pptx      ← 元の参照PPTX`);
  console.log(`\n[次のステップ] スライドを作成する:`);
  console.log(`  使用スキル: pptx`);
  console.log(`  参照仕様書: references/${company}/design-spec.json`);
  console.log(`  固定スライド XML: references/${company}/fixed-slides/`);
  // サムネイル生成（オプション）
  if (args.thumbnail === true) {
    console.log("\nサムネイルを生成中...");
    runThumbnail(pptxPath);
  }
}

// ─── Step 1b: extract-fixed ───────────────────────────────────

async function cmdExtractFixed(args) {
  const pptx    = args._[0];
  const company = requireArg(args, "company", "--company <name> が必要です");

  const pptxPath = pptx
    ? path.resolve(pptx)
    : path.join(ROOT, "references", company, "reference.pptx");

  if (!fs.existsSync(pptxPath)) {
    throw new Error(`参照PPTXが見つかりません: ${pptxPath}\n  先に analyze を実行するか --pptx でパスを指定してください`);
  }

  step("extract-fixed", `固定レイアウトスライドを抽出: ${path.relative(ROOT, pptxPath)}`);

  const result = spawnSync("python3", [
    path.join(ROOT, "scripts", "extract-fixed-slides.py"),
    pptxPath,
    "--company", company,
  ], { cwd: ROOT, encoding: "utf8", stdio: "inherit" });

  if (result.status !== 0) throw new Error("固定スライド抽出に失敗しました");

  console.log(`\n✓ references/${company}/fixed-slides/ に保存しました`);
  console.log(`  title.xml: 表紙の固定流用元`);
  console.log(`  content-tpl.xml: 上部ヘッダー帯の固定流用元`);
}

// ─── 自社スキル: init-skill ────────────────────────────────────

async function cmdInitSkill(args) {
  const source  = args._[0];
  const company = requireArg(args, "company", "--company <name> が必要です");

  step("init", `自社専用スキルを初期化: pptx-${company}`);

  const script = path.join(ROOT, "scripts", "company-skill", "init-company-skill.js");
  const scriptArgs = ["--company", company];
  if (source) scriptArgs.push("--source", path.resolve(source));
  if (args.update) scriptArgs.push("--update");
  if (args.force)  scriptArgs.push("--force");

  const result = spawnSync("node", [script, ...scriptArgs], {
    cwd: ROOT, encoding: "utf8", stdio: "inherit"
  });
  if (result.status !== 0) throw new Error("スキル初期化に失敗しました");
}

// ─── Step 2.5: intake ────────────────────────────────────────

async function cmdIntake(args) {
  const layout = args.layout || args.t;
  const company  = requireArg(args, "company", "--company <name> が必要です");

  if (!layout) {
    throw new Error(`--layout <type> が必要です\n  利用可能: ${listOutlineLayouts().join(", ")}`);
  }

  const script = path.join(ROOT, "scripts", "build-intake-questions.js");
  const scriptArgs = ["--company", company, "--layout", layout];
  if (args.output) scriptArgs.push("--output", path.resolve(args.output));

  step("intake", `deck-planner 用の逆質問UI JSONを生成: ${company} / ${layout}`);

  const result = spawnSync("node", [script, ...scriptArgs], {
    cwd: ROOT, encoding: "utf8", stdio: "inherit"
  });
  if (result.status !== 0) throw new Error("逆質問UI JSONの生成に失敗しました");
}

// ─── Step 3: create-plan ────────────────────────────────────

async function cmdCreatePlan(args) {
  const brief = args._[0];
  const company = requireArg(args, "company", "--company <name> が必要です");

  if (!brief) {
    throw new Error("内容ブリーフを指定してください\n  例: node workflow.js create-plan briefs/acme-proposal.json --company acme");
  }

  const briefPath = path.resolve(brief);
  if (!fs.existsSync(briefPath)) {
    throw new Error(`内容ブリーフが見つかりません: ${brief}`);
  }

  step("plan", `design-spec から編集計画を生成: ${path.basename(briefPath)}`);

  const script = path.join(ROOT, "scripts", "build-edit-instructions.js");
  const scriptArgs = [briefPath, "--company", company];
  if (args.output) scriptArgs.push("--output", path.resolve(args.output));
  const result = spawnSync("node", [script, ...scriptArgs], {
    cwd: ROOT, encoding: "utf8", stdio: "inherit"
  });
  if (result.status !== 0) throw new Error("編集指示JSONの生成に失敗しました");
}

// ─── Step 3b: build-deck ────────────────────────────────────

async function cmdBuildDeck(args) {
  const planArg = args._[0];
  if (!planArg) {
    throw new Error("edit plan を指定してください\n  例: node workflow.js build-deck plans/acme-proposal-edit-plan.json");
  }

  const planPath = path.resolve(planArg);
  if (!fs.existsSync(planPath)) {
    throw new Error(`edit plan が見つかりません: ${planArg}`);
  }

  step("build", `edit plan から最終PPTXを生成: ${path.basename(planPath)}`);

  const script = path.join(ROOT, "scripts", "render-design-spec-deck.py");
  const scriptArgs = [script, planPath];
  if (args.output) scriptArgs.push("--output", path.resolve(args.output));

  const result = spawnSync("python3", scriptArgs, {
    cwd: ROOT, encoding: "utf8", stdio: "inherit"
  });
  if (result.status !== 0) throw new Error("最終PPTXの生成に失敗しました");
}

// ─── 自社スキル: refine-skill ──────────────────────────────────

async function cmdRefineSkill(args) {
  const adjusted = args._[0];
  const company  = requireArg(args, "company", "--company <name> が必要です");
  const before   = args.before;

  if (!adjusted) throw new Error("調整済みの .pptx ファイルを指定してください\n  例: node workflow.js refine-skill adjusted.pptx --company acme");

  step("refine", `自社スキルを更新: pptx-${company}`);

  const script = path.join(ROOT, "scripts", "company-skill", "refine-company-skill.js");
  const scriptArgs = [script, path.resolve(adjusted), "--company", company];
  if (before) scriptArgs.push("--before", path.resolve(before));
  const result = spawnSync("node", scriptArgs, {
    cwd: ROOT, encoding: "utf8", stdio: "inherit"
  });
  if (result.status !== 0) throw new Error("スキル更新に失敗しました");
}

// ─── Step 4: outline ──────────────────────────────────────────

async function cmdOutline(args) {
  const layout = args.layout || args.t;
  const company  = args.company  || args.c || "default";
  const output   = args.output   || args.o;
  const topic    = args.topic    || "";

  const outlinesDir = path.join(ROOT, "outlines");
  const available   = listOutlineLayouts();

  if (!layout) {
    console.log("利用可能な構成レイアウト:");
    available.forEach(t => console.log(`  - ${t}`));
    console.log("\n使い方: node workflow.js outline --layout <type> --company <name> --output briefs/<name>.json");
    return;
  }

  const srcFile = path.join(outlinesDir, `${layout}.js`);
  if (!fs.existsSync(srcFile)) {
    throw new Error(`構成レイアウトが見つかりません: ${layout}\n利用可能: ${available.join(", ")}`);
  }

  const destFile = output || path.join("briefs", `${company}-${layout}.json`);
  const destPath = path.resolve(destFile);

  if (fs.existsSync(destPath)) {
    throw new Error(`既にファイルが存在します: ${destFile}\n別の --output を指定するか、既存ファイルを削除してください`);
  }

  step(3, `空の brief 雛形を作成: ${layout}`);

  const layoutExists = fs.existsSync(path.join(ROOT, "references", company, "config.json"));
  if (!layoutExists) {
    console.log(`⚠  references/${company}/config.json が見つからないため company: "default" のままにします`);
    console.log(`   先に: node workflow.js analyze <old.pptx> --company ${company}  を実行するか`);
    console.log(`   references/${company}/config.json を手動で作成してください`);
  }

  delete require.cache[require.resolve(srcFile)];
  const outline = JSON.parse(JSON.stringify(require(srcFile)));
  if (layoutExists) outline.company = company;
  if (topic) replacePlaceholders(outline, topic);
  outline.companySkill = "pptx";
  outline.generatedAt = new Date().toISOString();
  outline.briefStatus = outline.briefStatus || "draft-layout";

  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  fs.writeFileSync(destPath, JSON.stringify(outline, null, 2) + "\n", "utf8");

  console.log(`✓ 作成: ${destFile}`);
  console.log("  これは本番内容ではなく、未入力の内容ブリーフ雛形です。");
  console.log("  実際のテーマ・対象者・ゴール・各スライド内容を埋めてから create-plan に進んでください。");
  console.log("\n次に行うこと:");
  console.log("  1. 実案件のテーマ・対象者・ゴール・各スライド内容をこの brief に埋める");
  console.log("  2. その後で create-plan を実行する");
  console.log(`  node workflow.js create-plan ${destFile} --company ${company}`);
  console.log(`  使用スキル: pptx`);
  console.log(`  参照: references/${company}/design-spec.json`);
}

// ─── Step 5: qa ───────────────────────────────────────────────

async function cmdQA(args) {
  const pptx = args._[0];
  if (!pptx) throw new Error("確認対象の .pptx を指定してください\n  例: node workflow.js qa output/example.pptx");

  const pptxPath = path.resolve(pptx);
  if (!fs.existsSync(pptxPath)) throw new Error(`ファイルが見つかりません: ${pptx}`);

  step(5, `品質確認: ${pptx}`);

  // テキスト抽出（内容確認）
  console.log("\n── テキスト内容を確認 ──");
  const mdResult = spawnSync("python3", ["-m", "markitdown", pptxPath], {
    cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"]
  });
  if (mdResult.status === 0 && mdResult.stdout) {
    console.log(mdResult.stdout.slice(0, 2000));
    if (mdResult.stdout.length > 2000) console.log("... (省略)");
  } else {
    console.log("(markitdown が未インストール: pip install 'markitdown[pptx]' でインストール可能)");
  }

  // サムネイル生成
  console.log("\n── サムネイルを生成 ──");
  runThumbnail(pptx);

  // leftover テキストチェック
  if (mdResult.status === 0 && mdResult.stdout) {
    const leftovers = mdResult.stdout.match(/(xxxx|lorem|ipsum|placeholder|【[^】]*】|\[.*?\])/gi);
    if (leftovers && leftovers.length > 0) {
      console.warn(`\n⚠  未記入のプレースホルダーが残っています:`);
      [...new Set(leftovers)].forEach(s => console.warn(`   "${s}"`));
    } else {
      console.log("\n✓ プレースホルダーのチェック: 問題なし");
    }
  }

  if (args["ocr-qa"] || args.ocrqa) {
    try {
      runOcrQa(pptxPath, {
        report: args.report,
        refitOutput: args["refit-output"] || args.refitOutput,
      });
    } catch (err) {
      if (args["strict-ocr-qa"]) throw err;
      console.warn(`\n[WARN] OCR/画像ベース QA は完了しませんでした: ${err.message}`);
    }
  }

  console.log("\n✓ QA完了。サムネイルを目視確認してください。");
  console.log("  問題があれば PPTX を修正して再度 qa を実行してください。");
}

function runOcrQa(pptxPath, opts = {}) {
  if (!pptxPath || !fs.existsSync(pptxPath)) {
    throw new Error(`OCR QA 対象の .pptx が見つかりません: ${pptxPath || "(unknown)"}`);
  }

  console.log("\n── OCR/画像ベース QA を実行 ──");
  const reportPath = opts.report
    ? path.resolve(opts.report)
    : path.join(ROOT, "output", `${path.parse(pptxPath).name}-qa-report.json`);
  const refitOutput = opts.refitOutput
    ? path.resolve(opts.refitOutput)
    : path.join(ROOT, "output", `${path.parse(pptxPath).name}-refit.pptx`);

  const qaPython = fs.existsSync(path.join(ROOT, ".venv-qa", "bin", "python"))
    ? path.join(ROOT, ".venv-qa", "bin", "python")
    : "python3";

  const result = spawnSync(qaPython, [
    path.join(ROOT, "scripts", "ocr-slide-qa.py"),
    pptxPath,
    "--report", reportPath,
    "--refit-output", refitOutput,
  ], { cwd: ROOT, encoding: "utf8", stdio: "inherit" });

  if (result.status !== 0) throw new Error("OCR/画像ベース QA に失敗しました");
}

// ─── 一覧表示 ─────────────────────────────────────────────────

async function cmdListLayouts() {
  console.log("利用可能な企業レイアウト (references/):");
  const { listLayouts } = require("./lib/theme");
  listLayouts().forEach(t => {
    const dir = path.join(ROOT, "references", t);
    let name = t;
    try {
      const themeJs  = path.join(dir, "theme.js");
      const cfgJson  = path.join(dir, "config.json");
      if (fs.existsSync(themeJs)) {
        delete require.cache[require.resolve(themeJs)];
        name = require(themeJs).name || t;
      } else if (fs.existsSync(cfgJson)) {
        name = JSON.parse(fs.readFileSync(cfgJson, "utf8")).name || t;
      }
    } catch (_) {}
    console.log(`  ${t.padEnd(20)} ${name}`);
  });
}

async function cmdListOutlines() {
  console.log("利用可能な構成レイアウト (outlines/):");
  listOutlineLayouts().forEach(t => {
    const srcFile = path.join(ROOT, "outlines", `${t}.js`);
    delete require.cache[require.resolve(srcFile)];
    const mod = require(srcFile);
    console.log(`  ${t.padEnd(20)} ${(mod.description || mod.name || "")}`);
  });
}

// ─── ユーティリティ ───────────────────────────────────────────

function step(n, label) {
  console.log(`\n${"─".repeat(50)}`);
  const prefix = typeof n === "number" ? `Step ${n}` : n.toUpperCase();
  console.log(` ${prefix}: ${label}`);
  console.log("─".repeat(50));
}

function requireArg(args, key, msg) {
  const v = args[key] || args[key[0]];
  if (!v) throw new Error(msg);
  return v;
}

function listOutlineLayouts() {
  const dir = path.join(ROOT, "outlines");
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter(f => f.endsWith(".js"))
    .map(f => f.replace(".js", ""));
}

function replacePlaceholders(value, topic) {
  if (typeof value === "string") {
    return value
      .replace(/【トピックを入力】/g, topic)
      .replace(/\[TOPIC\]/g, topic);
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) value[i] = replacePlaceholders(value[i], topic);
    return value;
  }
  if (value && typeof value === "object") {
    for (const key of Object.keys(value)) value[key] = replacePlaceholders(value[key], topic);
    return value;
  }
  return value;
}

function runThumbnail(pptxPath) {
  const thumbnailScript = path.join(ROOT, ".claude", "skills", "pptx", "scripts", "thumbnail.py");
  if (!fs.existsSync(thumbnailScript)) {
    console.log("(.claude/skills/pptx/scripts/thumbnail.py が見つかりません)");
    return;
  }
  const r = spawnSync("python3", [thumbnailScript, path.resolve(pptxPath)], {
    cwd: ROOT, encoding: "utf8", stdio: "inherit"
  });
  if (r.status !== 0) {
    console.log("(サムネイル生成に失敗。LibreOffice が必要な場合があります)");
  }
}

function ensureCompanyLayoutDirs(company) {
  const layoutDir = path.join(ROOT, "references", company);
  const pastPptxDir = path.join(layoutDir, "past-pptx");
  const referencesDir = path.join(layoutDir, "references");
  fs.mkdirSync(layoutDir, { recursive: true });
  fs.mkdirSync(pastPptxDir, { recursive: true });
  fs.mkdirSync(referencesDir, { recursive: true });
  ensurePastPptxReadme(company, pastPptxDir);
  return { layoutDir, pastPptxDir, referencesDir };
}

function ensurePastPptxReadme(company, pastPptxDir) {
  const readmePath = path.join(pastPptxDir, "README.md");
  if (fs.existsSync(readmePath)) return readmePath;

  const content =
`# Past PPTX Archive

このフォルダに ${company} の過去PPTXを格納します。

- \`node workflow.js analyze --company ${company}\` は、このフォルダ内の \`.pptx\` を解析対象として扱います
- ここに入れたPPTXの表紙レイアウトと各スライド上部ヘッダーは、生成スライド上で完全再現する前提です
- 一方で本文テキストは、都度その案件の要件に合わせて作成します
`;

  fs.writeFileSync(readmePath, content, "utf8");
  return readmePath;
}

function listPptxFiles(dirPath) {
  if (!fs.existsSync(dirPath)) return [];
  return fs.readdirSync(dirPath, { withFileTypes: true })
    .filter(entry => entry.isFile() && /\.pptx$/i.test(entry.name))
    .map(entry => path.join(dirPath, entry.name))
    .sort((a, b) => a.localeCompare(b, "ja"));
}

function archivePptxToDir(sourcePath, destDir) {
  const resolvedSource = path.resolve(sourcePath);
  const destPath = path.join(destDir, path.basename(resolvedSource));
  if (resolvedSource !== path.resolve(destPath)) {
    fs.copyFileSync(resolvedSource, destPath);
  }
  return destPath;
}

function parseArgs(argv) {
  const result = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith("--")) {
        result[key] = next === "false" ? false : next === "true" ? true : next;
        i++;
      } else {
        result[key] = true;
      }
    } else if (a.startsWith("-") && a.length === 2) {
      const key = a.slice(1);
      const next = argv[i + 1];
      if (next && !next.startsWith("-")) {
        result[key] = next;
        i++;
      } else {
        result[key] = true;
      }
    } else {
      result._.push(a);
    }
  }
  return result;
}

function printHelp() {
  console.log(`
スライドワークフロー（企業ブランド分析 → スライド作成）

使い方: node workflow.js <command> [options]

─── 企業ブランド登録 ──────────────────────────────────────────
  prepare-company --company <name>
    企業参照フォルダと past-pptx/ を先に作成
    ※ 初回の「開始」フローで、企業名を受け取った直後に実行する想定

  analyze   [<input.pptx> ...] --company <name>
    会社参照PPTXを解析 → brand.json / design-spec.json / fixed-slides/ を生成
    ※ input を省略した場合は references/<company>/past-pptx/ 内の .pptx を自動解析

  extract-fixed [<input.pptx>] --company <name>
    固定レイアウトスライドを再抽出

─── QA・その他 ────────────────────────────────────────────────
  qa        <output.pptx> [--ocr-qa] [--strict-ocr-qa] [--report <path>] [--refit-output <path>]
    サムネイル生成 & 内容チェック
    ※ --ocr-qa を付けると OCR/画像ベースのはみ出し検知も実行

  refine-skill <adjusted.pptx> --company <name> [--before <pptx>]
    微調整済みPPTXを再解析して brand.json / design-spec.json を更新

  outline   --layout <type> --company <name> --output <briefs/x.json>
    空の内容ブリーフ雛形を作成
    type: ${listOutlineLayouts().join(", ") || "(outlines/ を参照)"}

  build-deck <plan.json> [--output <output.pptx>]
    表紙は fixed cover、本文は fixed header + 新規生成bodyで最終PPTXを作成

  references   参照フォルダ一覧
  outlines    構成レイアウト一覧

オプション:
  -h, --help  ヘルプを表示

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 標準フロー
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  ─── Phase 1: 参照PPTXを登録 ────────────────────────
  1. node workflow.js prepare-company --company acme
  2. references/acme/past-pptx/ に過去PPTXを置く
  3. node workflow.js analyze --company acme
     もしくは node workflow.js analyze ref.pptx --company acme
     → references/acme/brand.json        ブランド情報（色・フォント・サイズ）
     → references/acme/design-spec.json  本文生成用デザイン仕様書
     → references/acme/past-pptx/        過去PPTXの入力保存先
     → references/acme/fixed-slides/     表紙 / 上部ヘッダー参照XML
     → references/acme/reference.pptx    参照PPTX

  ─── Phase 2: plan と deck を作成 ───────────────────
  4. node workflow.js create-plan briefs/acme-proposal.json --company acme
     → plans/acme-proposal-edit-plan.json
  5. node workflow.js build-deck plans/acme-proposal-edit-plan.json
     → output/acme-proposal-deck.pptx
  6. 表紙:
       references/acme/fixed-slides/title.xml をそのまま流用
       レイアウト/装飾は完全再現し、テキストのみ差し替え
  7. 本文スライド:
       references/acme/fixed-slides/content-tpl.xml の上部ヘッダー帯を完全再現
       本文は brief / plan / design-spec から新規生成
       過去スライドの本文文言や本文レイアウトは再利用しない
  8. node workflow.js qa output/acme-proposal-deck.pptx

  ─── Phase 3: 微調整ループ ──────────────────────────
  9. (手動) output/acme-proposal-deck.pptx を微調整・保存
  10. node workflow.js refine-skill adjusted.pptx --company acme --before output/acme-proposal-deck.pptx
`);
}

main();
