---
name: pptx-tiermind
description: "tiermind 専用 pptx skill。表紙と上部ヘッダーは過去スライドを固定流用し、本文は design-spec をもとに新規生成する。"
---

# tiermind 専用 pptx Skill

この skill は base の `pptx` を母体にした **company skill** です。
目的は「表紙と上部ヘッダーは過去スライドのデザインをそのまま残しつつ、本文は案件内容に合わせて Claude が最適化して作る」ことです。

## 最重要ルール

- 表紙は `references/tiermind/fixed-slides/title.xml` を土台にし、レイアウト・装飾・ロゴ・余白はそのまま使う
- 各コンテンツスライドの上部ヘッダー帯は `references/tiermind/fixed-slides/content-tpl.xml` を土台にし、ブランド帯・ロゴ・ページ番号は壊さない
- 本文は参考スライドの本文を複製しない。必ず `brief` と `references/tiermind/design-spec.json` から書き起こす
- 本文で守るのは主に **配色・フォント** であり、本文レイアウトそのものを過去スライドからコピーする必要はない

## 作業開始時の宣言

作業開始時には必ず以下のように明記する:

- 使用スキル: `pptx`
- 使用スキル: `deck-planner`, `pptx`

## 基本フロー

1. まず `references/tiermind/design-spec.md` を読む
2. 次に `plans/*.md` を読み、各スライドの `surfaceMode` / `bodyBlueprint` / `bodyBlocks` を確認する
3. 表紙は fixed cover、本文スライドは fixed header を使う
4. 本文は `design-spec` の配色・フォントを守りながら、brief に合わせて新規に組み立てる
5. `node workflow.js build-deck <plan.json>` で最終PPTXを生成する
6. 生成後は必ず QA し、手修正したポイントを `refine-skill` で反映する

## 参照ファイル

- Reference directory: `references/tiermind/`
- Past PPTX archive: `references/tiermind/past-pptx/`
- Reference PPTX: `references/tiermind/reference.pptx`
- Design spec JSON: `references/tiermind/design-spec.json`
- Design spec Markdown: `references/tiermind/design-spec.md`
- Design summary: `references/tiermind/design-summary.md`
- Slide catalog: `references/tiermind/slide-catalog.md`
- Edit plans: `plans/*.json`
- Skill-local scripts: `.claude/skills/pptx-tiermind/scripts/`

## デザイントークン

### Colors

| Role | Hex |
|------|-----|
| primary | `0E59C2` |
| primaryDark | `3D3D3D` |
| accent | `C0504D` |
| text | `1F2933` |
| textMuted | `6B7280` |
| textLight | `FFFFFF` |
| bg | `FFFFFF` |

### Fonts

- Header: Noto Sans JP Bold
- Body: Noto Sans Kannada

### Font Scale

- Title: 28.8pt
- Heading: 25.4pt
- Subheading: 18pt
- Body: 23pt
- Caption: 11pt

### Spacing / Placements

- Spacing: `{"reserveTop":1.463,"reserveBottom":0.972,"sectionGap":0.34,"blockGap":0.18,"listItemGap":0.09}`
- Content area: `{"x":1.2,"y":1.463,"w":17.6,"h":8.815}`
- Brand mark: `{"x":14.361,"y":0.282,"w":2.154,"h":0.468}`
- Page number: `{"x":19.509,"y":10.628,"w":0.167,"h":0.208}`

## 本文生成ルール

- 本文は brief の内容から毎回書き起こし、参考スライドの本文文言を流用しない。
- 表紙と上部ヘッダーは固定流用し、編集してよいのは基本的に content area 内だけに限定する。
- 本文の配色は primary=0E59C2 / primaryDark=3D3D3D / accent=C0504D を主軸にする。
- 見出しと本文のフォントは header=Noto Sans JP Bold / body=Noto Sans Kannada を守る。
- 文字サイズは title=28.8pt / heading=25.4pt / body=23pt / caption=11pt を基準にする。
- 余白は sectionGap=0.34inch / blockGap=0.18inch を下回らないように保つ。
- 強調色は 1 スライドあたり 1〜2 箇所に留め、情報整理は構造で解決する。
- 本文量が多すぎる場合は無理に詰め込まず、要約するか複数スライドへ分割する。

## Body Recipes

### title

- Structure: fixed cover + title/subtitle replacement only
- Max body items: 0
- Visual direction: 表紙面は本文を増やさず、タイトルと副題だけを差し替える。
- Emphasis rule: 強調は cover 側の既存装飾に任せる。

### general-content

- Structure: headline + lead + 3 to 4 key points
- Max body items: 5
- Visual direction: 左にメッセージ、右に小さな図版かアイコンを 1 つ置く。
- Emphasis rule: 強調したい語だけ primary か accent を使う。

### content-heavy

- Structure: headline + grouped bullets + short takeaway
- Max body items: 6
- Visual direction: 段落を詰め込みすぎず、2 つまでの情報グループに分ける。
- Emphasis rule: 見出しで情報を分節し、色での差別化は最小限にする。

### cards-or-grid

- Structure: headline + 3 to 4 cards with one-line captions
- Max body items: 5
- Visual direction: カードは同じ幅で揃え、各カードの文字量は短く保つ。
- Emphasis rule: カード見出しだけを太字か accent 色で強調する。

### image-plus-text

- Structure: headline + short lead + supporting points + one visual
- Max body items: 5
- Visual direction: 片側に図版、反対側に 3 つ前後の要点を置く。
- Emphasis rule: 画像が主役なので色による強調は控えめにする。

### stats

- Structure: headline number + 2 to 4 supporting stats + short interpretation
- Max body items: 4
- Visual direction: 数字を大きく、説明を短く。統計はカードか縦並びで整理する。
- Emphasis rule: 最重要の数値だけ primary または accent を使う。

### timeline

- Structure: headline + 3 to 5 sequential steps + next action
- Max body items: 5
- Visual direction: 流れが一目で読めるように左から右、または上から下に並べる。
- Emphasis rule: 現在地や重要な節目だけを強調色で示す。

### agenda

- Structure: headline + agenda list + short expectation note
- Max body items: 6
- Visual direction: 各項目は短く揃え、番号やドットで読み順を明確にする。
- Emphasis rule: 番号や区切り線だけを軽く強調する。

### compare

- Structure: headline + 2-column comparison + summary row
- Max body items: 4
- Visual direction: 左右で情報量を揃え、軸ラベルを先に明示する。
- Emphasis rule: 優位差や結論だけを accent で示す。

### section-or-message

- Structure: short headline + one message + optional subline
- Max body items: 2
- Visual direction: 情報量は増やさず、セクション転換のメッセージに徹する。
- Emphasis rule: 色より余白で印象を作る。

### closing

- Structure: closing message + CTA or next step
- Max body items: 2
- Visual direction: 終わりの一言が目立つように中央寄せか大きめの余白を使う。
- Emphasis rule: 最後の CTA だけを強調する。


## デザイン仕様書サマリー

# Design Spec

- Company: tiermind
- Reference PPTX: references/tiermind/reference.pptx
- Generated: 2026-04-08T04:31:38.942Z

## Fixed Reuse

- Cover: exact-layout-reuse / references/tiermind/fixed-slides/title.xml
- Cover rule: 表紙は参照PPTXのレイアウトと装飾を完全再現し、差し替えるのは案件ごとのテキストのみ。
- Content header: exact-header-reuse / references/tiermind/fixed-slides/content-tpl.xml
- Header rule: 各コンテンツスライドの上部ヘッダー帯は参照PPTXから完全再現し、ロゴ・ブランド表記・ページ番号・帯の装飾は壊さない。
- Content body: design-spec-driven-generation
- Body rule: 本文は brief と design-spec から新規に組み立てる。参考スライドの本文文言や本文レイアウトをそのまま複製しない。

## Design Tokens

- Slide size: 20" x 11.25"
- Density: dense
- Colors: {"primary":"0E59C2","primaryDark":"3D3D3D","accent":"C0504D","text":"1F2933","textMuted":"6B7280","textLight":"FFFFFF","bg":"FFFFFF","accentPalette":["0E59C2","3D3D3D","C0504D","0F52A4","454545","0A69E7"]}
- Fonts: {"header":"Noto Sans JP Bold","body":"Noto Sans Kannada"}
- Font scale: {"title":28.8,"heading":25.4,"subheading":18,"body":23,"caption":11,"emphasis":25}
- Spacing: {"reserveTop":1.463,"reserveBottom":0.972,"sectionGap":0.34,"blockGap":0.18,"listItemGap":0.09}

## Placements

- Brand mark: {"x":14.361,"y":0.282,"w":2.154,"h":0.468}
- Page number: {"x":19.509,"y":10.628,"w":0.167,"h":0.208}
- Header band: null
- Footer mark: null
- Content area: {"x":1.2,"y":1.463,"w":17.6,"h":8.815}
- Fallback icon right: {"x":16,"y":2.163,"w":2.8,"h":2.8}
- Fallback icon left: {"x":1.2,"y":2.163,"w":2.8,"h":2.8}

## Body Generation Rules

- 本文は brief の内容から毎回書き起こし、参考スライドの本文文言を流用しない。
- 表紙と上部ヘッダーは固定流用し、編集してよいのは基本的に content area 内だけに限定する。
- 本文の配色は primary=0E59C2 / primaryDark=3D3D3D / accent=C0504D を主軸にする。
- 見出しと本文のフォントは header=Noto Sans JP Bold / body=Noto Sans Kannada を守る。
- 文字サイズは title=28.8pt / heading=25.4pt / body=23pt / caption=11pt を基準にする。
- 余白は sectionGap=0.34inch / blockGap=0.18inch を下回らないように保つ。
- 強調色は 1 スライドあたり 1〜2 箇所に留め、情報整理は構造で解決する。
- 本文量が多すぎる場合は無理に詰め込まず、要約するか複数スライドへ分割する。

## Body Recipes

### title

- Structure: fixed cover + title/subtitle replacement only
- Max body items: 0
- Visual direction: 表紙面は本文を増やさず、タイトルと副題だけを差し替える。
- Emphasis rule: 強調は cover 側の既存装飾に任せる。

### general-content

- Structure: headline + lead + 3 to 4 key points
- Max body items: 5
- Visual direction: 左にメッセージ、右に小さな図版かアイコンを 1 つ置く。
- Emphasis rule: 強調したい語だけ primary か accent を使う。

### content-heavy

- Structure: headline + grouped bullets + short takeaway
- Max body items: 6
- Visual direction: 段落を詰め込みすぎず、2 つまでの情報グループに分ける。
- Emphasis rule: 見出しで情報を分節し、色での差別化は最小限にする。

### cards-or-grid

- Structure: headline + 3 to 4 cards with one-line captions
- Max body items: 5
- Visual direction: カードは同じ幅で揃え、各カードの文字量は短く保つ。
- Emphasis rule: カード見出しだけを太字か accent 色で強調する。

### image-plus-text

- Structure: headline + short lead + supporting points + one visual
- Max body items: 5
- Visual direction: 片側に図版、反対側に 3 つ前後の要点を置く。
- Emphasis rule: 画像が主役なので色による強調は控えめにする。

### stats

- Structure: headline number + 2 to 4 supporting stats + short interpretation
- Max body items: 4
- Visual direction: 数字を大きく、説明を短く。統計はカードか縦並びで整理する。
- Emphasis rule: 最重要の数値だけ primary または accent を使う。

### timeline

- Structure: headline + 3 to 5 sequential steps + next action
- Max body items: 5
- Visual direction: 流れが一目で読めるように左から右、または上から下に並べる。
- Emphasis rule: 現在地や重要な節目だけを強調色で示す。

### agenda

- Structure: headline + agenda list + short expectation note
- Max body items: 6
- Visual direction: 各項目は短く揃え、番号やドットで読み順を明確にする。
- Emphasis rule: 番号や区切り線だけを軽く強調する。

### compare

- Structure: headline + 2-column comparison + summary row
- Max body items: 4
- Visual direction: 左右で情報量を揃え、軸ラベルを先に明示する。
- Emphasis rule: 優位差や結論だけを accent で示す。

### section-or-message

- Structure: short headline + one message + optional subline
- Max body items: 2
- Visual direction: 情報量は増やさず、セクション転換のメッセージに徹する。
- Emphasis rule: 色より余白で印象を作る。

### closing

- Structure: closing message + CTA or next step
- Max body items: 2
- Visual direction: 終わりの一言が目立つように中央寄せか大きめの余白を使う。
- Emphasis rule: 最後の CTA だけを強調する。

## デザイン分析サマリー

**スライドサイズ**: 20.0" × 11.25"  （18288000 × 10287000 EMU）

### テーマカラーマップ（schemeClr → 実 HEX 値）

| schemeClr | HEX | 役割 |
|-----------|-----|------|
| `dk1` | `000000` | テキスト（黒） |
| `lt1` | `FFFFFF` | 背景（白） |
| `dk2` | `1F497D` | プライマリダーク |
| `lt2` | `EEECE1` | セカンダリ（薄背景） |
| `accent1` | `4F81BD` | アクセント1（メイン） |
| `accent2` | `C0504D` | アクセント2 |
| `accent3` | `9BBB59` | アクセント3 |
| `accent4` | `8064A2` | アクセント4 |
| `accent5` | `4BACC6` | アクセント5 |
| `accent6` | `F79646` | アクセント6 |

### 実際によく使われている色

company skill で色ルールを決めるときの参考値。

| HEX | 出現回数 |
|-----|---------|
| `FFFFFF` | 115 |
| `0E59C2` | 63 |
| `000000` | 52 |
| `3D3D3D` | 37 |
| `0F52A4` | 36 |
| `454545` | 35 |
| `0A69E7` | 24 |
| `7DD5FF` | 19 |
| `6D9BCC` | 18 |
| `FEFEFE` | 18 |

> 推奨: まず theme color を優先し、ここに出てくる色は実運用で使われている補助色として扱う。

### フォント（出現頻度順）

- `Noto Sans JP Bold` （224 件）
- `Helvetica World Bold` （46 件）
- `Noto Sans Kannada` （44 件）
- `Noto Sans JP` （18 件）
- `Ubuntu` （13 件）

### 推奨フォントルール

- Header: `Noto Sans JP Bold`
- Body: `Noto Sans Kannada`

### フォントサイズ（出現頻度順）

どのサイズ帯が多いかを把握し、見出し・本文・注釈の基準を作るための参考値。

| pt | XML sz 値 | 出現回数 |
|----|----------|---------|
| 18.0pt | `1800` | 84 |
| 23.0pt | `2300` | 57 |
| 16.0pt | `1600` | 56 |
| 28.8pt | `2877` | 47 |
| 20.0pt | `2000` | 40 |
| 23.0pt | `2299` | 36 |
| 25.4pt | `2539` | 34 |
| 11.0pt | `1100` | 28 |
| 24.4pt | `2435` | 28 |
| 25.0pt | `2499` | 24 |
| 20.6pt | `2059` | 24 |
| 24.8pt | `2480` | 22 |

### 共通要素（全スライドの 50%以上に存在）

### 固定要素（意味付き）

| Role | 色 | 代表位置 | 存在率 |
|------|----|----------|--------|
| `page-number` | `FFFFFF` | (19.509, 10.628, 0.167, 0.208) | 83% |
| `brand-mark` | `FFFFFF` | (14.361, 0.282, 2.154, 0.468) | 71% |

### 配置ルール

- `page-number`: (19.509, 10.628, 0.167, 0.208) / 83%
- `brand-mark`: (14.361, 0.282, 2.154, 0.468) / 71%

ヘッダー、ロゴ、フッターなど“その会社らしさ”の骨格になりやすい要素。
company skill では、まずこれらの recurring element を再現する。

| 色 | 幅(inch) | 高(inch) | X(inch) | Y(inch) | 存在率 |
|----|---------|---------|---------|---------|--------|
| `FFFFFF` | 2.1 | 0.5 | 17.375 | 0.26 | 71% |
| `3D3D3D` | 0.2 | 0.2 | 19.509 | 10.599 | 50% |

## スライドカタログ

# Slide Catalog: 生成AIリテラシー研修.pptx

- Slide count: 24

## Slides

| # | Preview |
|---|---------|
| 1 | TierMind \| 生成AIリテラシー研修 \| 株式会社タカショーデジテック様 \| 2025.08.28 \| 1 |
| 2 | 3 \| TierMind \| キックオフMTGのアジェンダ \| プロジェクトゴールと概要の共有 \| 経験則としての大企業における失敗の実践知 \| 必要なコミットメント \| KPI・マイルストーンの策定基準 \| 3ヶ月間のロードマップ |
| 3 | 4 \| 実際の実務環境を活用し、手を動かしながら学ぶ「実践形式」を重視 \| 導入推進に関するKPI策定やガバナンスの提案 \| そのプロセスで得た知識や技術を体系化し、社内活用できる汎用的なナレッジに \| ツール利活用や運用面でのベストプラクティスを展開 \| TierMind \| ゴールは「生成AI社内活用事例を作り、全社展開の基盤を築くこと \| 」 |
| 4 | TierMind \| トライアル期間でのご支援内容 \| 実際の課題に基づいた \| 実践的な研修を行う \| 実際の課題を解決するワークショップで、現場運用できる成果物を共に作りながら学ぶ形式 \| 月1回の経営層戦略会議（対面） \| 実施状況のレビューや改善への協議 \| ①人事総務の文章作成業務 |
| 5 | 6 \| 経験知に裏付けられた根拠ある生成AI導入を |
| 6 | 7 \| 大手企業での試行錯誤の末に得た最適解を惜しみなく展開し導入を推進 \| TierMind \| 実践知を元に根拠のある推進体制の構築が可能に \| 和歌山大学大学院卒。機械学習によるデータ分析を専攻し、修了に伴いAI教育/開発事業にて起業。現在は最大手モビリティ企業でリスキリング責任者を担当し、上場企業や金融機関等で導入支援を行う。株式会社TierMind代表。 \| 西山 泰仙 \| 株式会社TierMind 代表取締役 \| TAIZEN |
| 7 | 8 \| 「 \| 既に活用 \| 」、「 \| 具体的な案件を推進中」 \| の企業を対象に期待に対する効果を集計 \| ← 期待を超える結果を出す企業も少なくない \| ← 期待を下回る企業は2.5社に1社 |
| 8 | 9 \| 知技・環境・評価の側面で9つの障壁 \| 実践知 |
| 9 | Point3 \| Point1 \| Point2 \| 生成AI活用の \| 基礎知識・技術不足 \| 機能的制約を知らず疲弊 \| （ \| 活用の目的化 |
| 10 | Point6 \| Point4 \| Point5 \| ガイドラインの不備と \| セキュリティ懸念 \| ツール利用環境への \| 限定的なアクセス \| 管理職層の理解不足と |
| 11 | Point9 \| Point7 \| Point8 \| 導入効果の定量的な \| 測定不全 \| 活用インセンティブ \| 設計の欠如 \| 短期的・直接的なKPI |
| 12 | 13 \| コミットメントの主体を明確化する必要がある |
| 13 | TierMind \| 導入主体のコミットメントがないと成功は掴めない現状 \| 評価体制 \| 知識・技術 \| ガイドラインの不備と \| セキュリティ懸念 \| 導入効果の定量的な \| 測定不全 |
| 14 | 15 \| 生成AI導入による人件費削減だけで \| ROIを＋にするという考えのみでは危険 \| （ \| もちろん可能ではある \| ） |
| 15 | 16 \| 二年間、業界の最前線で遂行した者としての視点で検討・協議します。 \| 従業員の能力UP（自社レベル設計 or 資格取得） \| 業務フロー自動化案件数 \| 固定費削減（残業代カット or 人員削減とセット） \| 売上向上（人事評価等によるアウトプットのQCD評価とセット） \| 業務の心理的負担軽減 \| 従業員の働きやすさ指標（eNPS指標） |
| 16 | 生成AI利用頻度が高い人ほど働きやすさも向上 \| 毎日使う \| 週に3〜4日使う \| 週に1〜2日使う \| 業務利用頻度 \| eNPS平均スコア \| 業務利用しない \| 7.2 |
| 17 | 19 \| この3ヶ月間で何を提供できるか |
| 18 | NOW \| TierMind \| 3ヶ月間のロードマップ \| 1ヶ月目 \| 準備 \| 対象業務ヒアリング \| 社内環境確認 \| （オンサイト×1回） |
| 19 | TierMind \| 第1回研修：チャットAIの活用 \| LLMの基本を理解し、チャット形式での活用法をマスタ \| ー。 \| AIアプリ（ChatGPT）の多様な機能を体験し、業務効率化のヒントを得る \| 。 \| 対象課題 \| 習得技術 |
| 20 | TierMind \| 第2回研修：GPTs作成でAI活用業務の再現性向上 \| GPTsの作成を通じて、社内情報を学習させた専用AIを構築する。 \| 出力の再現性を高めるシステムプロンプトとRAG精度向上テクニックを習得。 \| 対象課題 \| 習得技術 \| 最終成果物 \| 社内FAQの精度向上と運用効率化 |
| 21 | TierMind \| 第3回研修：AIとシステム連携による業務自動化 \| API連携とGASコーディングの基礎を学び、より踏み込んだ業務自動化の可能性を探る。特に新卒採用のスカウト業務や受発注業務の自動化を \| 対象課題 \| 習得技術 \| 最終成果物 \| 人事総務部：求職者登録サイトの情報を基にしたスカウト文自動生成・送付 \| 業務部：受発注システム関連の自動化検討 |
| 22 | TierMind \| 週次MTGのイメージ \| AXに関する相談をお受けします。 \| 推進戦略や自動化相談など制約なし \| 事前に質問等を \| 2営業日前までに展開 \| いただくとスムーズに回答可能です。 \| 相談テーマとしての価値提供 |
| 23 | TierMind \| ネクストアクション \| 直近のアクション一覧 \| Before時点でのアンケート収集 \| プロジェクトKPIと計測方法の確定 \| 最低限のガイドライン明文化 \| 第一回研修の日程と参加者の確定 \| 週次MTG/月次MTGの日時確定 |
| 24 | 26 \| 生成AIは工数削減だけではなく \| 価値創造にも活用できる \| Appendix |

> 使い方: company skill 作成時に、各スライドがどの役割を持つか人がラベル付けしていく。


## 運用ループ

1. 過去PPTXを `references/tiermind/past-pptx/` に格納する
2. `node workflow.js analyze --company tiermind`
3. `node workflow.js init-skill references/tiermind/reference.pptx --company tiermind`
4. `node workflow.js intake --layout proposal --company tiermind`
5. `deck-planner` で逆質問し、実案件の内容を `brief.json` に反映する
6. `node workflow.js create-plan <brief.json> --company tiermind`
7. `node workflow.js build-deck plans/<plan>.json --output output/tiermind-deck.pptx`
8. plan を見ながら、表紙は fixed cover、本文は fixed header + design-spec-driven body generation で作られていることを確認する
9. `node workflow.js qa output/tiermind-deck.pptx`
10. 微調整後に `node workflow.js refine-skill adjusted.pptx --company tiermind --before output/tiermind-deck.pptx`

## 禁止事項

- 参考スライドの本文文言や本文レイアウトをそのまま複製する
- 表紙や上部ヘッダーを pptxgenjs で描き直す
- design-spec を見ずに generic な色や余白へ戻す
- 本文量が多いのに 1 枚へ無理に詰め込む
- root の `scripts/*.py` をスライド作成の主経路にする

---

Base references:
- `.claude/skills/pptx/SKILL.md`
- `.claude/skills/pptx/editing.md`
- `.claude/skills/pptx/pptxgenjs.md`
