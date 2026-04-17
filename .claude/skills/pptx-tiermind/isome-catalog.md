# アイソメラボ イラストカタログ

スライド作成時にコンテンツに合ったイラストを選んで埋め込む。
出典: https://isome-lab.com/ — 商用利用可・無料・透過SVG

## 使い方

```javascript
// SVGは透過背景・縦横比固定で埋め込む（pptxgenjs）
slide.addImage({
  path: "https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/{hash}/{name}.svg",
  x: 6.3, y: 1.5, w: 3.2, h: 3.2,
  sizing: { type: 'contain', w: 3.2, h: 3.2 }
});
```

**ルール**:
- `sizing: { type: 'contain' }` で縦横比を固定（必須）
- `x/y/w/h` の `w` と `h` は同じ値にして正方形の枠を作る
- SVGは透過背景のためそのまま重ねて使える
- スライドのコンテンツに合致するものを1枚だけ選ぶ（詰め込まない）
- `image-right` パターン: `x: 6.3, y: 1.3, w: 3.2, h: 3.2`
- `image-left` パターン: `x: 0.3, y: 1.3, w: 3.2, h: 3.2`
- コーナー装飾: `x: 7.0, y: 4.0, w: 2.5, h: 2.5, transparency: 20`

---

## AI・人工知能

キーワード: AI, 人工知能, ロボット, 機械学習, ChatGPT

| イラスト | SVG URL |
|---|---|
| AI（シンボル）2 | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/877ebbae54294d448b6e6c31e2dfc5dd/ai_02.svg |
| AI（シンボル）3 | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/a3fbabe29b02492485371171c48bef66/ai_03.svg |
| ロボット | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/d0a111fa7e3149f9a462dc140391c271/robot_01.svg |

---

## DX・デジタル変革

キーワード: DX, デジタル化, デジタル変革, 変革, トランスフォーメーション

| イラスト | SVG URL |
|---|---|
| DX化1（ガッツポーズ） | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/bce4fe82b1464fdfa242c74c7def0fee/dx_01.svg |
| DX化2（グラフ+人） | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/cae673187d6f43cc858ecf681572476f/dx_02.svg |
| DX化3（階段+女性） | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/4d90f4dfeb3341599229d15086bf9c64/dx_03.svg |
| ペーパーレス | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/e5b20506b2634876a84df1ffe9bccb4b/paperless_01.svg |

---

## エンジニアリング・開発

キーワード: 開発, エンジニア, コーディング, プログラミング, Webサイト, システム開発

| イラスト | SVG URL |
|---|---|
| コーディング1 | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/1a1c8599a0864b99916cb1a4a2324db0/coding_01.svg |
| コーディング2 | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/29ecddafa2eb44d091cd0ebc5935625e/coding_02.svg |
| サイト設計 | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/ef9ca261b9834dd1ac66d9ecdfa69b66/web-design_01.svg |
| サイトテスト | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/6e618fe0e58343ea9160ef3900f09b22/testing-the-site_01.svg |
| サイト公開 | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/3c80968f0f8a4c1f921a42ba553f7748/publish-the-web-site_01.svg |
| 動画制作 | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/4d1e555b6ca44dba8412fc7aa97276fb/video-production_01.svg |

---

## KPI・成果・目標

キーワード: KPI, KGI, 成果, 目標, 達成, 実績, 指標

| イラスト | SVG URL |
|---|---|
| KPI1 | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/1aa377517e264dc5ba963c6241e9b11f/kpi_01.svg |
| KPI2 | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/62fee33f210b44a8bfa6af48c8dc94a1/kpi_02.svg |
| KPI3 | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/6a1e1b34c10d4919acf81928fb1cc4f9/kpi_03.svg |
| KGI1 | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/5829a64fcd8b4b51a40453a895431aac/kgi_01.svg |
| KGI2 | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/ec63283aa8694654b915409944b73e45/kgi_02.svg |
| KGI3 | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/3a775864665a40bc8f62c94da140433c/kgi_03.svg |
| 成果1 | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/2d4b9646ba734d0280899b9a61953aba/achievement_01.svg |
| 成果2 | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/9b71c0e5f4634fc8833fb469be011dd5/achievement_02.svg |

---

## データ・分析・グラフ

キーワード: データ分析, 統計, グラフ, 可視化, マーケティング, BI

| イラスト | SVG URL |
|---|---|
| 統計可視化1 | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/fcc60a91af4a48c39850becc32945221/statistical-visualization_01.svg |
| 統計可視化2 | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/5635b43f390e42ca8e124b15b93c6899/statistical-visualization_02.svg |
| ロードマップ2 | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/be8f8db0bd764a67946c502e28107f5a/roadmap_02.svg |

---

## テレワーク・リモートワーク

キーワード: テレワーク, リモートワーク, 在宅, PC作業, 働き方

| イラスト | SVG URL |
|---|---|
| PCの前で考える女性1 | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/a1faf7ee491e4ee4af0d4fc6d04b57fd/woman-thinking-in-front-of-pc_01.svg |
| PCの前で考える男性1 | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/aefb01b2214b40b9ba719e5c06ce3b95/man-thinking-in-front-of-pc_01.svg |
| PCの前で考える女性2 | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/6c68fa29b9724f918c9bd45489ddb25b/woman-thinking-in-front-of-pc_02.svg |
| PCの前で考える男性2 | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/af83587503154052826bd1ee467ff5b3/man-thinking-in-front-of-pc_02.svg |
| 個室ワークスペース | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/b7ffa3f9fbd64789bff036133a14fe7a/private-work-space_01.svg |
| 進捗の共有 | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/76a02ae2cd6c4c97ad5f3b85759f9c17/progress-sharing_01.svg |
| 残業 | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/1f3955a1dd344d4c8d0acee2979766f1/overtime_01.svg |

---

## オンライン・コミュニケーション

キーワード: オンライン, Web会議, ビデオ通話, ヒアリング, サポート, 24時間対応

| イラスト | SVG URL |
|---|---|
| オンラインでのヒアリング | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/2e9c7e38eba943f7906a2612071172c9/online-hearing_01.svg |
| 24時間365日のサポート | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/5f999c9ed80e4478b1254b66f38fd94c/24hours-365days-support_01.svg |
| お知らせ | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/a7c0ff01230a4f31905cd8d1b8ba8db2/announcement_01.svg |

---

## タスク・プロジェクト管理

キーワード: タスク管理, プロジェクト, 進捗, 管理, スケジュール

| イラスト | SVG URL |
|---|---|
| タスク管理 | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/982bbe3af37344b9997d4efa1f3e5334/task-management_01.svg |
| 紙管理 | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/f4e35a3146c44778881fa85cd8d11abb/paper-management_01.svg |
| コンビワーク3（チーム） | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/7a77482b48ef425f86d2e4da811e1d1a/combination-work_03.svg |
| コンビワーク4（チーム） | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/59251004af1542b7afeb64b517b3b139/combination-work_04.svg |

---

## 採用・人材・面接

キーワード: 採用, 人材, 面接, リクルート, 求人

| イラスト | SVG URL |
|---|---|
| 面接1 | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/fae542256f334e4f93fd21750f89ce3b/job-interview_01.svg |
| 面接2 | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/3e8c6efe1f824118ad1b7ebbb17e24cf/job-interview_02.svg |
| 集団面接 | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/35c3d018a7b34ddb8af47e13f17d9b8d/job-group-interview_01.svg |

---

## 契約・サービス利用

キーワード: 契約, 申込, サービス利用, 手続き, 合意

| イラスト | SVG URL |
|---|---|
| 契約4 | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/2718f00eeaa745b5a06a6e0d265b7829/contract_04.svg |
| 契約6 | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/ea87926534934b0fb5897ca4af181926/contract_06.svg |
| PCを持ちガッツポーズの女性 | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/97f17a63f13440499b5f78a814ee13e3/woman-holding-a-pc-and-making-a-fist-pump-with-one-hand_01.svg |
| PCを持ちガッツポーズの男性 | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/f91c4c937ac54e95a4ed8797e65bacc9/man-holding-a-pc-and-making-a-fist-pump-with-one-hand_01.svg |

---

## グローバル・ビジネス展開

キーワード: グローバル, 海外展開, 国際化, 世界, 多言語

| イラスト | SVG URL |
|---|---|
| グローバル化 | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/900c6f25555f40fbaf99e5926e4df6a6/globalization_01.svg |

---

## キャッシュレス・決済・金融

キーワード: キャッシュレス, 決済, クレジットカード, QRコード, フィンテック

| イラスト | SVG URL |
|---|---|
| QRコード | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/9f154f631e734508903fec37344c170c/qr-code_01.svg |
| QRコード（読込） | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/be23481bf44d49d7b8a598eb4a0e1649/qr-code_02.svg |
| クレジットカード（縦） | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/6ab00ee3a53d4f35bf8cfefb0f9984eb/credit-card-stand-up_01.svg |
| クレジットカード（横） | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/e37864ef118c4372ab06d70c9f248562/credit-card-laid-down_01.svg |
| バーコード | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/ca180bb171dc4837991a9b763e6a2014/barcode_01.svg |
| 電卓 | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/3650d33f861648b8bf475696080c8ebb/calculator_01.svg |
| 自動販売機 | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/cfe3ae771c374252a0a5ec1ba7027653/vending-machine_01.svg |

---

## セキュリティ・認証

キーワード: セキュリティ, ログイン, 認証, パスワード, 不正利用

| イラスト | SVG URL |
|---|---|
| ログイン1 | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/28dba96225554d53905504b7cf9b84e2/login_01.svg |
| ログイン2 | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/335664373d5c42659950a5af9130aaed/login_02.svg |
| 悪質ユーザーの利用停止 | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/6d809d162c5043749d7c822836c2d41b/suspension-of-malicious-users_01.svg |

---

## 仕組み・プロセス・歯車

キーワード: 仕組み, プロセス, 自動化, 機械, 連携, 設計

| イラスト | SVG URL |
|---|---|
| 複数の厚い歯車 | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/30e92485b84242509eb9cdb1fd6829b0/thick-gears_01.svg |
| 厚い歯車1 | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/b207b8da3d1b48f3ade094563910c7bf/thick-gear_01.svg |
| 複数の薄い歯車 | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/e210086bd16e45678ddaf2f5aee215ac/thin-gears_01.svg |

---

## 検討・考え中

キーワード: 検討, 課題, 悩み, 考え中, 問題, 要件定義

| イラスト | SVG URL |
|---|---|
| 考える女性（上半身） | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/91e6eff3a382470aa107ea1eda1b8322/thinking-woman-upper-body_02.svg |
| 考える男性（上半身） | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/8e6064c5175541dbb0722b04ff05ef5b/thinking-man-upper-body_02.svg |

---

## 見積り・費用

キーワード: 見積り, コスト, 費用, 料金, 価格

| イラスト | SVG URL |
|---|---|
| 見積り2 | https://images.microcms-assets.io/assets/3108baf27c514de9a380143a046133bc/8aaae787b8244fc0b627084bf828b497/estimate_02.svg |

---

## 追加で探す場合

特定のテーマで上記に合うものがない場合は、以下で検索できる:
- サイト内検索: `https://isome-lab.com/search?q={キーワード}`
- タグ別: `https://isome-lab.com/tag/{英語タグ名}`
- カテゴリ別: `https://isome-lab.com/category/{英語カテゴリ名}`

タグ一覧（主要なもの）: work, ai, dx, iot, marketing, task, telework, online, company, engineer, graphs, finance, cashless, saving, health, travel, vehicle
