# CLAUDE.md

このリポジトリで AI エージェントが守るべき前提をまとめる。

## このリポジトリの目的

**会社参照PPTXからは表紙と上部ヘッダーだけをそのまま流用し、本文は `design-spec` をもとに Claude が案件内容に合わせて新規生成すること。**

## 参照フォルダの構成

```text
references/<company>/
  brand.json              ← 固定要素位置などの参考情報
  config.json             ← テーマカラー・フォントの抽出値
  design.json             ← 詳細デザイン分析
  design-summary.md       ← design.json の人間向けサマリー
  design-spec.json        ← 本文生成で守るデザイン仕様書
  design-spec.md          ← design-spec の人間向けサマリー
  slide-catalog.md        ← 参照PPTXの各スライド内容一覧
  past-pptx/              ← 企業の過去PPTX入力フォルダ
  reference.pptx          ← 元の参照PPTX
  references/             ← 複数参照PPTXの保存先
  fixed-slides/           ← 表紙と上部ヘッダー参照用XML
    title.xml / title.xml.rels
    content-tpl.xml / content-tpl.xml.rels
  fixed-slides-index.json ← 固定スライドのメタ情報
```

## 2レイヤー設計

### Layer 1 — 過去スライドをそのまま流用する部分

- `references/<company>/fixed-slides/title.xml` は表紙の参照元として使う
- `references/<company>/fixed-slides/content-tpl.xml` は本文スライド上部ヘッダーの参照元として使う
- 表紙は「完全再現」扱いにし、差し替えるのはタイトルや副題などのテキストだけ
- 本文スライドでは、ロゴ・帯・ページ番号を含むヘッダー帯だけをそのまま流用する
- これらを pptxgenjs で描き直そうとしない

### Layer 2 — Claude が新規生成する本文部分

- ヘッダー帯より下のコンテンツエリアだけを編集対象にする
- 本文は参考スライドの本文文言や本文レイアウトを複製しない
- 本文は `design-spec.json` の配色・フォントを守って新規生成する
- 会社らしさは主に cover / header / color / font で担保する
- 案件ごとの情報設計、要約、図解方針は Claude が最適化する

## 必須ルール

1. まず参考PPTXを分析する  
   参照PPTXがある場合、いきなり本文を作り始めない。必ず `analyze` を実行し、`design-spec` と `fixed-slides/` を揃える。

2. 表紙と上部ヘッダーは必ず固定流用する  
   表紙と header 帯は `fixed-slides/` の XML を使う。描き直しは禁止。

3. 本文は design-spec ベースで作る  
   色・フォント・余白・情報密度は `design-spec` を守る。本文の内容と構造だけを案件に合わせて変える。

4. 本文の直接コピーは禁止  
   参考スライドの本文文言、本文レイアウト、図版構成をそのまま複製しない。

5. plan の主語は exemplar ではない  
   `create-plan` 後に見るべきなのは `surfaceMode` / `bodyBlueprint` / `bodyBlocks` / `designGuards`。

## 初回対話フロー

- ユーザーが `開始` と送ったら、最初に「今回作成したい企業名を入力してください。」とだけ返す
- 企業名を受け取ったら、`node workflow.js prepare-company --company <name>` を実行して `references/<company>/` と `past-pptx/` を作成する
- フォルダ作成後は「次に `past-pptx/` に企業の過去PPTXをインプットしてください。できたら『完了』と回答してください。」と案内する
- ユーザーが `完了` と返すまでは、逆質問や brief 作成には進まない
- `完了` の後に `analyze` → `intake` / `outline` → `create-plan` → `build-deck` の順で進める

## 標準フロー

### Step 1. 会社参照PPTXを登録・分析

```bash
node workflow.js analyze --company acme
```

生成物:

- `references/acme/design-spec.json`
- `references/acme/design-spec.md`
- `references/acme/brand.json`
- `references/acme/fixed-slides/`
- `references/acme/reference.pptx`

### Step 2. 内容を整理する

```bash
node workflow.js intake --layout proposal --company acme
node workflow.js outline --layout proposal --company acme
```

逆質問は `deck-planner` を使う。

### Step 3. 編集 plan を作る

```bash
node workflow.js create-plan briefs/acme-proposal.json --company acme
```

plan に含まれる主な項目:

- `surfaceMode`
- `bodyBlueprint`
- `bodyBlocks`
- `designGuards`
- `editHints`

### Step 4. スライドを作る

```bash
node workflow.js build-deck plans/acme-proposal-edit-plan.json
```

- 表紙は fixed cover を使う
- 本文スライドは fixed header を使う
- 本文だけを `design-spec` と plan に沿って新規生成する

### Step 5. QA / 学習ループ

```bash
node workflow.js qa output/acme-proposal-deck.pptx
node workflow.js refine-skill adjusted.pptx --company acme --before output/acme-proposal-deck.pptx
```

## 参照優先順位

新規スライド作成時の優先順位は次です。

1. `brief`
2. `plans/*.json`
3. `references/<company>/design-spec.json`
4. `references/<company>/fixed-slides/`
5. `references/<company>/brand.json`

## 禁止事項

- 参照PPTXがあるのに分析せずに generic なスライドを作ること
- 表紙や上部ヘッダーを pptxgenjs で再現しようとすること
- 参考スライドの本文文言や本文レイアウトをそのままコピーすること
- `design-spec` を無視して配色や余白を崩すこと
- 情報量が多いのに無理に 1 枚へ押し込むこと

## 補足

- `README.md`: ユーザー向けの全体説明
- `workflow.js`: analyze / create-plan / build-deck / refine-skill / qa の導線
- `scripts/`: 解析スクリプト群
- `.claude/skills/pptx/`: base skill
- `.claude/skills/pptx-<company>/`: 会社別に補足情報を持たせる場合の任意 skill
- `references/<company>/`: 会社ごとの参照フォルダ
