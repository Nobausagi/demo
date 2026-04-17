async function generateDeck(deck) {
  throw new Error(
    "pattern-based generator は廃止されました。design-spec.json と fixed-slides/ を使って、表紙/ヘッダー固定流用 + 本文生成の流れで作成してください。"
  );
}

module.exports = {
  generateDeck,
};
