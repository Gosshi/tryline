# 得点図の国旗とクラブのバッジ

## 背景

`specs/feat-match-scoring-figure.md` の得点図（PR #972・#973）は、チームを色と短い名前だけで示している。Owner の要望で、国は国旗、クラブはバッジを図の中に出す（2027-01-01、見本を Owner が確認済み）。

クラブの本物のロゴは使わない。リポジトリに画像が無く、実在ロゴを載せない従来の方針（`specs/feat-competition-key-visuals.md`、`specs/feat-upcoming-fixture-visual-redesign.md`）を続ける。今の盾形バッジと同じ形を、ジャージの色で描く。

参照（`docs/notes/match-figure-badges-2027-01-01/`）:

- `*-wide.svg` / `*-narrow.svg`: 図の**正解**。`final-nzl-rsa`・`semi-eng-rsa` は国旗、`club-full` は得点が最大まで入った架空のクラブ戦
- `badges.png`: リーグワン 12 チームのバッジと、追加する 13 か国の国旗の一覧
- `flags/*.svg`: 追加する国旗の素材と `LICENSE`

## スコープ

対象:

1. 得点図のクロスバーの下に、国旗かバッジを 1 チーム 1 つ置く
2. 絵文字しか無い 13 か国に SVG の国旗を足す
3. リーグワン 12 チームのバッジの文字を決める
4. 試合ページのスコア帯（予定・進行中の試合、スコアを隠した状態）のクラブのバッジも、同じ色と文字にする
5. `design.md` の得点図の節に 1 段落足す

対象外:

- 本物のクラブロゴ、大会ロゴ、画像の新規取得（素材は上のフォルダにそろえてある）
- 試合カード、カレンダー、チームページのクラブのバッジ（`TeamBadge` の盾の色と文字は今のまま）
- DB の `short_code`・`logo_url`・`flag_code`、`/api/v1/*`、iOS アプリ
- 図の球・ポール・スコアの位置、配色の規則

2 は `getTeamFlagSvg` を使うほかの画面（試合カード、カレンダー、チームページ、チーム選択、ストーリーズ用の画像）にも効く。**これは意図した変更。** Windows では国旗の絵文字が「US」のような文字で出るため。

## データモデル変更 / API サーフェス / LLM 連携

HTTP API・DB・LLM の変更なし。依存パッケージは足さない。

### 国旗（`lib/format/team-identity.ts`）

`TEAM_FLAGS` に次の 13 件を足す: `canada`・`chile`・`georgia`・`hong-kong-china`・`namibia`・`portugal`・`romania`・`samoa`・`spain`・`tonga`・`uruguay`・`usa`・`zimbabwe`。

- 中身は `flags/<slug>.svg` をそのまま使う。図形や色を描き直さない
- 出典は npm の `country-flag-icons` 1.6.22（MIT）の `3x2`。`TEAM_FLAGS` の直前に、出典と著作権表示（`LICENSE` の 1〜3 行目）をコメントで書く
- `getTeamFlag`（絵文字）の戻り値は変えない

### バッジの文字（`lib/format/team-kit.ts`）

```ts
export function getTeamBadgeText(slug: string, shortCode: string): string;
```

次の 12 チームは表の文字、ほかは `shortCode` をそのまま返す。`getTeamKitOrNull` の戻り値には足さない（既存テストが表と完全一致を見ているため）。

| slug | 文字 | | slug | 文字 |
|---|---|---|---|---|
| `saitama-wild-knights` | WK | | `urayasu-d-rocks` | DR |
| `kubota-spears` | SP | | `canon-eagles` | YE |
| `toyota-verblitz` | TV | | `mitsubishi-dynaboars` | DB |
| `tokyo-suntory-sungoliath` | SG | | `ricoh-black-rams` | BR |
| `kobelco-kobe-steelers` | KS | | `shizuoka-blue-revs` | SBR |
| `toshiba-brave-lupus` | BL | | `honda-heat` | TH |

公式の略称ではなく、12 チームが互いに重ならないように決めた表示用の文字。

## UI サーフェス

### 図の中（`components/scoring-figure.tsx`）

`getTeamFlagSvg(slug)` が空でなければ国旗、空ならバッジ。`ScoringFigure` に渡すチームの情報に `slug` を足す。

| 項目（`viewBox` の単位） | wide | narrow |
|---|---|---|
| 中心の横位置（中央からの距離） | 90 | 54 |
| 中心の y | 289 | 271 |
| 国旗の幅 × 高さ | 126 × 84 | 78 × 52 |
| バッジの幅（盾の左右） | 108 | 66 |

- **国旗**: 外側に `viewBox="0 0 3 2"` の `<svg>` を置き、その中に国旗の SVG を入れる。白 3 の枠と、その外に `#17191f` 1 の枠を付ける（白い旗が白い地に溶けないため）
- **バッジ**: 今の `TeamBadge` の盾の path を `accent` で塗り、中央を基準に 0.86 倍した同じ path を `ground` で塗る。文字は `nameColor`、Outfit 700。色は `resolveMatchKits` の**入れ替え後**の値を使う
- 文字は盾の内側に収める。4 文字以上なら `textLength` で幅を 17（盾の幅 26 に対して）に収める
- 国旗とバッジには `aria-hidden` を付ける。図の `aria-label` は変えない
- 図の中なので、スコアを隠す設定では今の `data-spoiler-content` で一緒に隠れる
- **英語ページでキックが入りきらないとき**: 今は `+3 more` がクロスバーの下に出る。そのチームだけ国旗・バッジを描かない

### スコア帯（`components/match-header.tsx`）

`TeamBlock` の国旗は今のまま。クラブのときは、図と同じ描き方のバッジを今と同じ 36px で出す。盾の描画は 1 つの部品にまとめ、図と帯の両方で使う。`TeamBadge` の見た目は変えない。

帯のバッジには今と同じく `role="img"` と名前を付ける。名前は `shortCode` ではなく、表示する文字にする。

## 受け入れ条件

1. 国旗: 13 の slug で `getTeamFlagSvg` が `<svg` で始まり、`flags/<slug>.svg` と一致する（前後の空白を除く）。25 の代表すべてで空でない。クラブと未登録は空のまま。`canada` が空であることを見ている既存テスト 3 件（`tests/format/team-identity.test.ts`、`tests/components/team-badge.test.tsx`、`tests/components/flag-icon.test.tsx`）は新しい期待値に直す
2. `getTeamBadgeText`: 表の 12 件が一致し、互いに重複しない。`leinster` は `shortCode`、未登録も `shortCode`
3. 図: NZ 対 南アフリカで国旗が 2 つ、S東京ベイ 対 BL武蔵でバッジ「SP」「BL」が、wide と narrow の両方に出る。位置と大きさが参照 SVG と一致する
4. 代表とクラブの対戦（例 `japan` 対 `leinster`）で、片方が国旗、片方がバッジになる
5. 色の入れ替え: `honda-heat` 対 `ricoh-black-rams` で、BR東京のバッジが地 `#ffffff`・縁 `#000000`。`kubota-spears` の文字は `#17191f`
6. キック 6（うち DG 1）・トライ 14（narrow は 9）で、国旗・バッジが球、`DG`、ポール、クロスバー、芝のどれにも重ならない
7. 英語ページでキックが 7 本以上のチームは、国旗・バッジが無く `+n more` が出る。相手側は出る。日本語ページでは両方出る
8. スコアを隠した状態で図の国旗・バッジが `display: none`、帯のクラブのバッジは新しい色と文字で見える
9. 試合カードとカレンダーのクラブのバッジは、色と文字が今と同じ
10. 幅 320・390・768・1024・1280px で、国旗・バッジ・文字が切れない。narrow のバッジの文字は実寸 11px 以上
11. `pnpm tsc --noEmit`・`pnpm lint`・`pnpm test`・`pnpm build` が通り、CI が緑

壊して落ちる確認（変更は戻す）: 入れ替え前の色を使うと 5 が落ちる。7 の分岐を外すと 7 が落ちる。

### Owner が見て決めるもの（マージ前）

PR に幅 390 と 1280 の画面を貼る: 決勝（NZ 対 南アフリカ）、国旗を足した国の試合（例: 日本 対 サモア）、リーグワン 2 試合（うち 1 つは色の入れ替えが起きる組）、リーグワンのスコアを隠した状態、試合カードに足した国旗が出ている画面。**Owner の確認が済むまでマージしない。**

## 競合とマージ順

前提の PR #972・#973 はマージ済み。`components/scoring-figure.tsx`・`components/match-header.tsx`・`lib/format/team-identity.ts` を触る別の PR があれば、先に入った方に合わせる。

## 未解決の質問

なし。
