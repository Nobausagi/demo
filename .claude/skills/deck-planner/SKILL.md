---
name: deck-planner
description: "自社専用pptxスキル（pptx-{会社名}）が設定済みの企業で、逆質問によって今回作る資料の要件を詰め、brief を整え、作成後の微調整差分から学習ルールを整理するスキル。実案件の内容整理フェーズでは必ずこのスキルを使う。"
---

# Deck Planner スキル

## このスキルの目的

`deck-planner` は、**今回の資料で何を作るかを逆質問で決めるための専用スキル** です。

このリポジトリでは、

1. 参照PPTXを分析する
2. `pptx-{company}` を作る
3. `deck-planner` で実案件の内容を詰める
4. `create-plan` を作る
5. `pptx-{company}` で実際の PPTX を編集する

という流れを取ります。

このうち、**実案件の内容整理フェーズは必ず `deck-planner` を経由**します。

## 重要な前提

- `deck-planner` はデザイン生成エンジンではない
- `deck-planner` は逆質問と brief 整理の担当
- デザイン踏襲と実際の PPTX 編集は `pptx-{company}` が担当
- 逆質問フェーズでは、`workflow.js intake` が出す JSON を chat UI のタブ/ボタンとして使う

実際のクリックUIは chat ホスト側の役割であり、この repo はそのための選択肢JSONを出す。

## Step 0. `開始` から始まる初回導線

ユーザーが最初に `開始` と送ってきた場合は、逆質問を始めずに以下の順で進める。

1. まず「今回作成したい企業名を入力してください。」と返す
2. 企業名を受け取ったら、`node workflow.js prepare-company --company <name>` を実行する
3. 実行後は「次に `past-pptx/` に企業の過去PPTXをインプットしてください。できたら『完了』と回答してください。」と案内する
4. ユーザーが `完了` と返すまでは、逆質問や brief 整理には進まない

この初回導線では、質問を増やさず、企業名の確認と参照フォルダ準備を優先する。

## Step 1. 前提確認

まず company skill があるかを確認する。

```bash
node workflow.js references
```

対象会社の `references/<company>/` と `.claude/skills/pptx-<company>/` がなければ、先に `analyze` と `init-skill` を案内する。

## Step 2. intake JSON を起点に逆質問を始める

まず次を用意する。

```bash
node workflow.js intake --layout proposal --company acme
```

この JSON は、chat UI が順番に表示する

- タブ
- ボタン
- 選択カード

の元データである。

逆質問フェーズでは、**この JSON にある選択肢を優先して使う**。
選択肢に合わない場合だけ自由入力へ逃がす。

## Step 3. 逆質問で今回の資料要件を固める

最低限、次を確定させる。

1. この資料の目的
2. 主な想定読者
3. 枚数感
4. 今回強く打ち出す訴求軸
5. 落とせない要素

質問は1問ずつ分割してもよいが、**UI 上ではクリックで進められる選択肢を優先**する。

## Step 4. brief を作る

逆質問結果を `briefs/*.json` に反映する。

必要なら空の雛形を補助的に作ってよい。

```bash
node workflow.js outline --layout proposal --company acme
```

ただし `outline` は任意であり、主役は `deck-planner` が詰めた内容である。

brief には少なくとも次を入れる。

- テーマ
- 対象者
- ゴール
- 各スライドで伝える内容
- 足りない箇所のプレースホルダー

## Step 5. `create-plan` へ渡す

brief ができたら、次に `pptx-{company}` 用の編集計画を作る。

```bash
node workflow.js create-plan briefs/acme-proposal.json --company acme
```

ここで生成される `plans/*.json` は、

- どの参照 slide を土台にするか
- どこを固定要素として残すか
- layout にない本文をどう補完するか

を `pptx-{company}` へ渡すための指示書である。

## Step 6. `pptx-{company}` へ引き継ぐ

この段階で `deck-planner` の役目は一区切り。

次に使うスキルは:

- 使用スキル: `pptx-acme`

`pptx-{company}` は `plans/*.json` を見て、参照 slide の複製・差し替え・補完を行う。

## 微調整差分の整理に使う場合

調整済み `.pptx` が再インプットされた場合は、以下を整理する:

- どのスライドで何が修正されたか
- 情報の順序や構成がどう変わったか
- 文章量やトーンがどう変わったか
- 今後の骨子作成に反映すべきルールは何か

このときの出力は、単なる差分列挙ではなく

- 今回の修正から学べる構成ルール
- 次回以降の `pptx-{会社名}` に反映すべき示唆

まで含めること。

## 禁止事項

- `deck-planner` を使わずに実案件の内容整理を始めること
- 古い `pattern` ベースの deck.js 生成へ戻ること
- 逆質問フェーズで company skill だけに要件確定までやらせること
- `intake` の選択肢があるのに、毎回ゼロから自由質問だけで始めること
