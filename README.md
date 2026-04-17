# PPTX作成ワークフロー

このリポジトリは、企業の過去PowerPointを分析し、会社らしさを残した新規スライドを作るための土台です。

やることはシンプルです。

1. 過去PPTXを集める
2. AIがデザインの共通ルールを分析する
3. 実案件の内容をbriefにまとめる
4. `pptx` で新しいスライドを作る

大事なのは、**過去スライドを丸ごとコピーするための仕組みではない**という点です。

- 表紙は固定流用する
- 本文スライドの上部ヘッダー帯も固定流用する
- 本文そのものは、案件内容に合わせて新規に作る

つまり、**会社らしさは残しつつ、中身は毎回きちんと作り直す**ためのワークフローです。

## このREADMEで分かること

- このリポジトリが何をするものか
- 最初に何をすればよいか
- どのコマンドをどの順で使うか
- 生成されるファイルが何に使われるか
- やってはいけないこと

## 最初に理解しておきたいこと

このリポジトリでは、過去PPTXから主に次の2つを引き継ぎます。

- 表紙の見た目
- 本文スライド上部のヘッダー帯

一方で、引き継がないものは次です。

- 本文の文章
- 本文の情報設計
- 本文レイアウトの丸写し

本文では、`references/<company>/design-spec.json` に入った配色・フォント・余白ルールを守りながら、Claude が案件ごとに内容を再構成します。

## 使うスキル

このリポジトリで通常使うスキルは2つです。

- `pptx`
  参考スライド分析、edit plan作成、スライド作成、QAで使います。
- `deck-planner`
  逆質問やbrief整理で使います。

## 最短フロー

まずはこの順で進めれば大丈夫です。

1. 会社用フォルダを作る
2. 過去PPTXを `past-pptx/` に入れる
3. `analyze` で参照資産を作る
4. `deck-planner` で内容を詰める
5. `create-plan` で編集計画を作る
6. `build-deck` で最終PPTXを作る
7. `qa` で確認する

以下、順番に説明します。

## 標準フロー

### 1. 会社用フォルダを作る

```bash
node workflow.js prepare-company --company acme
```

これで `references/acme/` と `references/acme/past-pptx/` が作られます。

チャット運用で「開始」と来たときは、最初に企業名を聞き、このコマンドを実行してから次に進む想定です。

### 2. 過去PPTXを入れる

入れ先はここです。

```text
references/acme/past-pptx/
```

ここに企業の過去PPTXを置いておけば、後続の `analyze` で自動的に読み込みます。

### 3. 参考スライドを分析する

使用スキル: `pptx`

```bash
node workflow.js analyze --company acme
```

個別ファイルを直接渡すこともできます。

```bash
node workflow.js analyze ref-01.pptx ref-02.pptx --company acme
```

この工程で、AIが参考スライドを見て、次のような参照資産を作ります。

- `references/acme/design-spec.json`
- `references/acme/design-spec.md`
- `references/acme/brand.json`
- `references/acme/fixed-slides/`
- `references/acme/reference.pptx`
- `references/acme/slide-catalog.json`
- `references/acme/slide-pattern-bank.json`

ここでやっていることを人間向けに言い換えると、次の通りです。

- この会社で守るべき色やフォントは何かを整理する
- 表紙として固定流用すべき面を特定する
- 本文スライドで流用すべき上部ヘッダー帯を特定する
- 今後の作成で参照すべき資産を `references/<company>/` にまとめる

### 4. 逆質問を作る

使用スキル: `deck-planner`

```bash
node workflow.js intake --layout proposal --company acme
```

これで `intake/acme-proposal-questions.json` のようなファイルが作られます。

このJSONは、チャットUI側でタブやボタンとして描画するための入力です。案件の前提、対象者、ゴール、必要なスライドなどを整理するのに使います。

### 5. briefを用意する

使用スキル: `deck-planner`

```bash
node workflow.js outline --layout proposal --company acme
```

`outline` は空の雛形を作る補助コマンドです。すでにbriefがあるなら、`briefs/*.json` を直接作っても構いません。

briefで整理したい代表項目は次です。

- この資料の目的
- 誰に見せるか
- 何枚くらい必要か
- 各スライドで何を伝えるか

### 6. edit planを作る

使用スキル: `pptx`

```bash
node workflow.js create-plan briefs/acme-proposal.json --company acme
```

これで `plans/acme-proposal-edit-plan.json` と `.md` が作られます。

このplanは、Claudeに「どういう見た目と構成でスライドを作るべきか」を渡すための指示書です。主に次の情報が入ります。

- `surfaceMode`
  表紙を固定流用するか、本文スライドとして扱うか
- `bodyBlueprint`
  本文をどういう構造で組むか
- `bodyBlocks`
  briefの各項目を、どの本文要素に割り当てるか
- `designGuards`
  配色・フォント・余白の制約
- `editHints`
  そのスライドで気をつけること

### 7. スライドを作る

使用スキル: `pptx`

```bash
node workflow.js build-deck plans/acme-proposal-edit-plan.json
```

この段階では、単に「過去資料っぽい見た目にする」のではなく、次のルールで最終PPTXを組み立てます。

- 表紙は `fixed-slides/title.xml` をベースに使う
- 本文スライドの上部ヘッダー帯は `fixed-slides/content-tpl.xml` をベースに使う
- 本文は過去スライドからコピーしない
- 本文は `design-spec.json` を守って新規に組み立てる
- 情報が多いときは無理に1枚へ詰め込まず、要約か分割を選ぶ

ここで見る優先順位は次です。

1. brief
2. `plans/*.json`
3. `references/<company>/design-spec.json`
4. `references/<company>/fixed-slides/`
5. `references/<company>/brand.json`

要するに、**内容はbrief、本文設計はplan、デザイン制約はdesign-spec、固定の見た目はfixed-slides** です。

`build-deck` がやっていることは、次の2段階です。

- `plan` と `design-spec` を使って本文だけを新規生成する
- その本文を、参照PPTXから抽出した表紙と上部ヘッダーへ合成する

### 8. QAする

使用スキル: `pptx`

```bash
node workflow.js qa output/acme-proposal-deck.pptx
```

ここでは、内容確認とサムネイル生成を行います。

必要に応じてOCRベースのチェックも使えます。

```bash
node workflow.js qa output/acme-proposal-deck.pptx --ocr-qa
```

### 9. 微調整を反映する

人手でPowerPointを微調整したあと、その結果を今後の参照資産へ戻したい場合はこれを使います。

```bash
node workflow.js refine-skill adjusted.pptx --company acme --before output/acme-proposal-deck.pptx
```

これにより、`brand.json` や `design-spec.json` を再調整できます。

## どのファイルを見ればいいか

迷ったら、まず次の4つを見ると全体が追いやすいです。

- `references/<company>/design-spec.md`
  人間向けのデザイン要約です。
- `references/<company>/design-spec.json`
  本文生成で守るべき制約の本体です。
- `references/<company>/fixed-slides/`
  表紙や固定ヘッダーの流用元です。
- `plans/*.md`
  今回の案件でどう作るかの指示書です。

## ディレクトリ構成

```text
slide/
├── workflow.js
├── scripts/
├── references/<company>/
│   ├── past-pptx/
│   ├── references/
│   ├── fixed-slides/
│   ├── brand.json
│   ├── design.json
│   ├── design-summary.md
│   ├── design-spec.json
│   ├── design-spec.md
│   ├── slide-catalog.json
│   └── slide-pattern-bank.json
├── briefs/
├── intake/
├── plans/
├── outlines/
└── lib/
```

役割を一言で言うと次の通りです。

- `references/<company>/`
  会社ごとの参照資産置き場です。
- `briefs/`
  実案件の内容をまとめる場所です。
- `intake/`
  逆質問UI用のJSONを置く場所です。
- `plans/`
  スライド作成用の指示書を置く場所です。
- `scripts/`
  解析やplan生成の補助ロジックです。

## よく使うコマンド早見表

```bash
node workflow.js prepare-company --company acme
node workflow.js analyze --company acme
node workflow.js intake --layout proposal --company acme
node workflow.js outline --layout proposal --company acme
node workflow.js create-plan briefs/acme-proposal.json --company acme
node workflow.js build-deck plans/acme-proposal-edit-plan.json
node workflow.js qa output/acme-proposal-deck.pptx
node workflow.js refine-skill adjusted.pptx --company acme --before output/acme-proposal-deck.pptx
```

ヘルプを見たいときはこれです。

```bash
node workflow.js --help
```

## やってはいけないこと

- 参考PPTXがあるのに、分析せずに汎用的な資料を作る
- 表紙や上部ヘッダー帯をゼロから描き直す
- 過去スライドの本文文言や本文レイアウトをそのままコピーする
- `design-spec` を無視して色や余白を崩す
- `scripts/*.py` を人間の主作業入口として扱う
- 過去資料の悪い癖までそのまま持ち込む

## 困ったときの見方

困ったときは、次の順で確認すると切り分けしやすいです。

1. `brief` に必要情報が入っているか
2. `plans/*.md` に今回の作り方が明記されているか
3. `references/<company>/design-spec.md` に守るべきルールがあるか
4. `fixed-slides/` に流用元が揃っているか
5. `qa` を回して確認したか

## 前提環境

- Node.js 16以上
- 実行入口は基本的に `workflow.js`

`package.json` にある通り、通常の作業入口は `node workflow.js ...` です。
