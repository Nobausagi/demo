module.exports = {
  name: "Keynote Brief",
  description: "講演・イベント向けの空の内容ブリーフ雛形。実案件のテーマと内容をまだ入れていない初期レイアウト。",
  briefStatus: "draft-layout",
  company: "default",
  deckType: "keynote",
  slides: [
    {
      useCase: "title",
      content: {
        title: "【講演タイトル】",
        subtitle: "【サブタイトル】",
        date: "【日付】",
        presenter: "【登壇者名】",
        company: "【所属】",
      },
    },
    {
      useCase: "section-or-message",
      content: {
        title: "OPENING",
        subtitle: "【印象的なメッセージ】",
        footerNote: "【出典または補足】",
      },
    },
    {
      useCase: "agenda",
      content: {
        title: "Talk Flow",
        items: ["背景", "問い", "示唆", "実践"],
      },
    },
    {
      useCase: "general-content",
      content: {
        title: "背景",
        bullets: ["【内容】", "【内容】", "【内容】"],
      },
    },
    {
      useCase: "stats",
      content: {
        title: "キーファクト",
        stats: [
          { value: "【数値】", label: "【指標】" },
          { value: "【数値】", label: "【指標】" },
          { value: "【数値】", label: "【指標】" },
        ],
      },
    },
  ],
};
