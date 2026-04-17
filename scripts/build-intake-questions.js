#!/usr/bin/env node
/**
 * build-intake-questions.js
 *
 * deck-planner の逆質問フェーズで使う
 * UI 向けの選択肢JSONを生成する。
 *
 * 実際のクリックUI自体はチャットホスト側で実装し、
 * このJSONは「何を聞くか」「どんなタブを出すか」の
 * 契約データとして使う。
 */

const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");

function main() {
  const args = parseArgs(process.argv.slice(2));
  const company = args.company || args.c;
  const layout = args.layout || args.t;

  if (!company || !layout) {
    console.error("使い方: node scripts/build-intake-questions.js --company <name> --layout <type> [--output intake/x.json]");
    process.exit(1);
  }

  const outlinePath = path.join(ROOT, "outlines", `${layout}.js`);
  if (!fs.existsSync(outlinePath)) {
    console.error(`[ERROR] outlines/${layout}.js が見つかりません`);
    process.exit(1);
  }

  delete require.cache[require.resolve(outlinePath)];
  const outline = JSON.parse(JSON.stringify(require(outlinePath)));
  const configPath = path.join(ROOT, "references", company, "config.json");
  const config = fs.existsSync(configPath) ? JSON.parse(fs.readFileSync(configPath, "utf8")) : {};

  const payload = buildIntake({ company, layout, outline, config });
  const outputPath = args.output
    ? path.resolve(args.output)
    : path.join(ROOT, "intake", `${company}-${layout}-questions.json`);

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, JSON.stringify(payload, null, 2) + "\n", "utf8");

  console.log(`✓ 逆質問UI JSONを保存: ${path.relative(ROOT, outputPath)}`);
  console.log("  このJSONは chat UI がタブ/ボタンとして描画するための入力データです。");
  console.log(`  使用スキル: deck-planner, pptx`);
}

function buildIntake({ company, layout, outline, config }) {
  const companyName = config.name || company;
  const presets = getLayoutPresets(layout, outline);
  return {
    version: 1,
    company,
    companyName,
    companySkill: "pptx",
    layout,
    generatedAt: new Date().toISOString(),
    phase: "reverse-question",
    uiContract: {
      preferredRenderer: "sequential-tabs",
      selectionControl: "tabs",
      clickBehavior: "select-answer-and-advance",
      fallbackBehavior: "freeform-input",
    },
    instructions: [
      "逆質問フェーズでは必ず deck-planner を使う。",
      "チャットホストは questions を順番にタブ/ボタンとして表示する。",
      "ユーザーが選択した値は brief の対応フィールドへ反映する。",
      "選択肢に合わない場合だけ freeformFallback を使う。",
    ],
    briefTarget: {
      suggestedPath: `briefs/${company}-${layout}.json`,
      deckType: outline.deckType || layout,
      briefStatus: "needs-user-input",
    },
    questions: presets,
  };
}

function getLayoutPresets(layout, outline) {
  const defaultSections = (outline.slides || [])
    .map(slide => slide.content?.title || slide.useCase)
    .filter(Boolean)
    .slice(1, 6);

  const common = [
    {
      id: "goal",
      header: "目的",
      field: "meta.goal",
      control: "tabs",
      question: "この資料のあと、相手に何をしてほしいですか？",
      options: [
        { value: "approval", label: "意思決定", description: "承認・予算化・Go判断を狙う" },
        { value: "start-project", label: "導入検討開始", description: "具体検討やPoC開始を狙う" },
        { value: "understanding", label: "理解促進", description: "まず理解・共通認識形成を狙う" },
      ],
      freeformFallback: "goal_other",
    },
    {
      id: "audience",
      header: "対象",
      field: "meta.audience",
      control: "tabs",
      question: "主な想定読者は誰ですか？",
      options: [
        { value: "executives", label: "経営層", description: "意思決定・判断材料を重視する" },
        { value: "managers", label: "部門責任者", description: "実行性と優先順位を重視する" },
        { value: "members", label: "実務担当", description: "具体策と運用イメージを重視する" },
      ],
      freeformFallback: "audience_other",
    },
    {
      id: "length",
      header: "枚数",
      field: "meta.length",
      control: "tabs",
      question: "資料の厚みはどれくらいにしますか？",
      options: [
        { value: "short", label: "短め", description: "6〜8枚で要点だけに絞る" },
        { value: "standard", label: "標準", description: "9〜13枚でバランスよく説明する" },
        { value: "deep", label: "詳しく", description: "14枚以上で背景や根拠まで入れる" },
      ],
      freeformFallback: "length_other",
    },
  ];

  const byLayout = {
    proposal: [
      {
        id: "proposal_emphasis",
        header: "訴求軸",
        field: "meta.emphasis",
        control: "tabs",
        question: "今回いちばん強く打ち出す軸はどれですか？",
        options: [
          { value: "problem-solution", label: "課題解決", description: "現状課題と解決策のつながりを重視する" },
          { value: "roi", label: "効果・ROI", description: "費用対効果や成果見込みを重視する" },
          { value: "roadmap", label: "実行計画", description: "導入ステップや進め方を重視する" },
        ],
        freeformFallback: "proposal_emphasis_other",
      },
      {
        id: "proposal_sections",
        header: "構成",
        field: "meta.sectionBundle",
        control: "tabs",
        question: "どの構成バンドルを近い土台にしますか？",
        options: [
          { value: "standard-proposal", label: "標準提案", description: `目安: ${defaultSections.join(" / ")}` },
          { value: "roi-heavy", label: "効果重視", description: "期待効果・KPI・ROI の説明を厚くする" },
          { value: "roadmap-heavy", label: "導入重視", description: "実行ステップ・体制・進め方を厚くする" },
        ],
        freeformFallback: "proposal_sections_other",
      },
    ],
    internal: [
      {
        id: "internal_mode",
        header: "主題",
        field: "meta.internalMode",
        control: "tabs",
        question: "今回の社内資料の主題はどれですか？",
        options: [
          { value: "status", label: "進捗報告", description: "現状・進捗・残課題を整理する" },
          { value: "decision", label: "意思決定", description: "社内承認や判断材料を整える" },
          { value: "sharing", label: "共有・周知", description: "関係者の理解合わせを重視する" },
        ],
        freeformFallback: "internal_mode_other",
      },
    ],
    keynote: [
      {
        id: "keynote_style",
        header: "見せ方",
        field: "meta.keynoteStyle",
        control: "tabs",
        question: "講演資料の見せ方はどれに近いですか？",
        options: [
          { value: "story", label: "ストーリー", description: "流れとメッセージの印象を重視する" },
          { value: "fact", label: "ファクト", description: "数値や根拠を強めに見せる" },
          { value: "practical", label: "実践", description: "事例やノウハウを重視する" },
        ],
        freeformFallback: "keynote_style_other",
      },
    ],
    introduction: [
      {
        id: "intro_focus",
        header: "紹介軸",
        field: "meta.introFocus",
        control: "tabs",
        question: "会社紹介で強く見せたい軸はどれですか？",
        options: [
          { value: "company", label: "会社全体", description: "会社概要と信頼感を重視する" },
          { value: "value", label: "提供価値", description: "価値提案や強みを重視する" },
          { value: "proof", label: "実績", description: "数字・導入実績・事例を重視する" },
        ],
        freeformFallback: "intro_focus_other",
      },
    ],
  };

  const closing = [
    {
      id: "must_include",
      header: "必須項目",
      field: "meta.mustInclude",
      control: "tabs",
      question: "今回の資料で最も落とせない要素はどれですか？",
      options: [
        { value: "background", label: "背景・課題", description: "問題設定を丁寧に伝える" },
        { value: "solution", label: "提案・施策", description: "何をやるかを中心に伝える" },
        { value: "effect", label: "効果・次アクション", description: "成果見込みと次の一歩を重視する" },
      ],
      freeformFallback: "must_include_other",
    },
  ];

  return common.concat(byLayout[layout] || []).concat(closing);
}

function parseArgs(argv) {
  const result = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith("--")) {
        result[key] = next;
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

main();
