module.exports = {
  name: "Proposal Brief Draft",
  description: "提案資料向けの空の内容ブリーフ雛形。実案件のテーマと内容をまだ入れていない初期レイアウト。",
  briefStatus: "draft-layout",
  company: "default",
  deckType: "proposal",
  slides: [
    {
      useCase: "title",
      content: {
        title: "【提案タイトルを入力】",
        subtitle: "【サブタイトルを入力】",
        company: "【提案先企業名】",
        date: "【日付】",
        presenter: "【担当者名】",
      },
    },
    {
      useCase: "agenda",
      content: {
        title: "目次",
        items: ["現状と課題", "ご提案", "導入イメージ", "期待効果", "次のアクション"],
      },
    },
    {
      useCase: "general-content",
      content: {
        title: "現状と課題",
        subtitle: "【背景の要約】",
        bullets: ["【現状の整理】", "【課題1】", "【課題2】", "【課題3】"],
      },
    },
    {
      useCase: "compare",
      content: {
        title: "現状整理",
        cols: [
          { title: "現状", bullets: ["【項目1】", "【項目2】", "【項目3】"] },
          { title: "課題", bullets: ["【課題1】", "【課題2】", "【課題3】"] },
        ],
      },
    },
    {
      useCase: "section-or-message",
      content: {
        title: "ご提案",
        subtitle: "【一言での提案メッセージ】",
      },
    },
    {
      useCase: "general-content",
      content: {
        title: "提案概要",
        bullets: ["【提案内容1】", "【提案内容2】", "【提案内容3】"],
      },
    },
    {
      useCase: "timeline",
      content: {
        title: "導入ロードマップ",
        steps: [
          { label: "Phase 1", description: "【内容】" },
          { label: "Phase 2", description: "【内容】" },
          { label: "Phase 3", description: "【内容】" },
        ],
      },
    },
    {
      useCase: "stats",
      content: {
        title: "期待効果",
        stats: [
          { value: "【数値】", label: "【効果指標】" },
          { value: "【数値】", label: "【効果指標】" },
          { value: "【数値】", label: "【効果指標】" },
        ],
      },
    },
    {
      useCase: "closing",
      content: {
        title: "次のアクション",
        bullets: ["【合意したい事項】", "【次回までの宿題】", "【次回予定】"],
      },
    },
  ],
};
