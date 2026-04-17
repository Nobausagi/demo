module.exports = {
  name: "Introduction Brief",
  description: "会社紹介向けの空の内容ブリーフ雛形。実案件のテーマと内容をまだ入れていない初期レイアウト。",
  briefStatus: "draft-layout",
  company: "default",
  deckType: "introduction",
  slides: [
    {
      useCase: "title",
      content: {
        title: "【会社紹介タイトル】",
        subtitle: "【タグライン】",
        date: "【日付】",
        presenter: "【発表者】",
        company: "【会社名】",
      },
    },
    {
      useCase: "agenda",
      content: {
        title: "Overview",
        items: ["会社概要", "提供価値", "実績", "今後"],
      },
    },
    {
      useCase: "general-content",
      content: {
        title: "会社概要",
        bullets: ["【内容】", "【内容】", "【内容】"],
      },
    },
    {
      useCase: "cards-or-grid",
      content: {
        title: "提供価値",
        cols: [
          { title: "【価値1】", bullets: ["【内容】"] },
          { title: "【価値2】", bullets: ["【内容】"] },
          { title: "【価値3】", bullets: ["【内容】"] },
        ],
      },
    },
    {
      useCase: "stats",
      content: {
        title: "実績",
        stats: [
          { value: "【数値】", label: "【指標】" },
          { value: "【数値】", label: "【指標】" },
          { value: "【数値】", label: "【指標】" },
        ],
      },
    },
  ],
};
