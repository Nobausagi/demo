# Design Spec

- Company: tiermind
- Reference PPTX: references/tiermind/reference.pptx
- Generated: 2026-04-09T08:50:34.482Z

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

