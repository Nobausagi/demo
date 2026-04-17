module.exports = {
  name: "Internal Brief",
  description: "社内報告向けの空の内容ブリーフ雛形。実案件のテーマと内容をまだ入れていない初期レイアウト。",
  briefStatus: "draft-layout",
  company: "default",
  deckType: "internal",
  slides: [
    {
      useCase: "title",
      content: {
        title: "【報告タイトル】",
        subtitle: "【サブタイトル】",
        date: "【日付】",
        presenter: "【発表者】",
        company: "【会社名】",
      },
    },
    {
      useCase: "agenda",
      content: {
        title: "本日の内容",
        items: ["サマリー", "進捗", "課題", "次の打ち手"],
      },
    },
    {
      useCase: "stats",
      content: {
        title: "サマリー",
        stats: [
          { value: "【数値】", label: "【指標】" },
          { value: "【数値】", label: "【指標】" },
          { value: "【数値】", label: "【指標】" },
        ],
      },
    },
    {
      useCase: "compare",
      content: {
        title: "進捗と課題",
        cols: [
          { title: "進捗", bullets: ["【内容】", "【内容】"] },
          { title: "課題", bullets: ["【内容】", "【内容】"] },
        ],
      },
    },
    {
      useCase: "timeline",
      content: {
        title: "今後の予定",
        steps: [
          { label: "今週", description: "【内容】" },
          { label: "来週", description: "【内容】" },
          { label: "来月", description: "【内容】" },
        ],
      },
    },
  ],
};
