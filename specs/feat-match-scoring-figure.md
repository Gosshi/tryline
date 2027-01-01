# 試合ページの得点図と、チーム配色

## 背景

終了した試合のページは、冒頭に国旗とスコアの帯があるだけで、どう点が入った試合かは記事の途中まで読まないと分からない。Owner とデザイン案を比べ、次の形に決めた（2027-01-01）。

- H 型のゴールポストの絵 1 枚に、両チームの全得点を置く。全試合で同じ絵を使い、試合ごとに変わるのは色と球だけにする
- 背景はジャージの地の色、球・ポール・チーム名は 2 色目で描く
- 横に縦書きの見出しを置く（D037 の紙・墨・明朝の範囲内）

採用しなかったもの（作らない）: 点差の図、逆転の図、トライや DG だけの別の図、外したキック、軌跡の点線、「7トライ」のような大きな集計文字。

参照（`docs/notes/match-scoring-figure-2027-01-01/`）:

- `*-wide.svg` / `*-narrow.svg`: 3 試合ぶんの図の**正解**。座標・線幅・文字サイズはこれに合わせる
- `team-kits.png`、`kit-clash.png`: 全チームの配色と、色が重なる対戦の見本
- `page-desktop.png`、`page-mobile.png`: ページ全体の雰囲気の参考。**本文・リード文・「得点の内訳」表・見出しの文言は見本用で、実装しない**

## スコープ

対象:

1. チームごとの 2 色と図用の短い名前（`lib/format/team-kit.ts`、91 チーム）
2. 両チームの色が近いときの入れ替えの規則
3. 得点イベントから図のデータを作る関数（`lib/format/scoring-figure.ts`）
4. 図のコンポーネント（`components/scoring-figure.tsx`）と、終了した試合の `MatchHeader` への組み込み
5. 得点推移グラフ（`components/score-graph.tsx`）を階段状の線と新しい配色に変える
6. 試合ページ内のチーム色（ヘッダー、グラフ、得点一覧の縦線）を 1 の配色にそろえる
7. `design.md` に得点図と配色の節を足す

対象外:

- 記事本文、リード文、英語ページの見出し、LLM の処理
- 試合ページ以外のチーム色（試合カード、順位表、トップ、カレンダー、OG 画像、`/api/v1/*`、iOS アプリ）。`getTeamColor`・`getTeamColorOrNull`・`getTeamStripe*` の値は**変えない**
- 予定・進行中の試合に図を出すこと
- 得点データの取り込み、既存データの修正
- チーム名・`short_code` の変更

試合カードと試合ページで同じチームの色が違う状態が残る。ほかの面に広げるかは、本番で見てから決める。

## データモデル変更

なし。マイグレーションなし。

## API サーフェス

HTTP API の変更なし。内部の関数:

```ts
// lib/format/team-kit.ts
export type TeamKit = { ground: string; accent: string; label: string };
export type ResolvedTeamKit = {
  ground: string;
  accent: string;
  label: string | null; // 未登録の slug は null
  nameColor: string;
  ballTextColor: string;
  ballStroke: string;
  lineColor: string;
};
export function getTeamKitOrNull(slug: string): TeamKit | null;
export function resolveMatchKits(
  homeSlug: string,
  awaySlug: string,
): { home: ResolvedTeamKit; away: ResolvedTeamKit; dashAwayLine: boolean };

// lib/format/scoring-figure.ts
export type ScoringFigureKick = { kind: "penalty_goal" | "drop_goal"; minute: number | null };
export type ScoringFigureTry = {
  minute: number | null;
  converted: boolean;
  isPenaltyTry: boolean;
};
export type ScoringFigureSide = {
  kicks: ScoringFigureKick[];
  score: number;
  tries: ScoringFigureTry[];
};
export type ScoringFigureData = { home: ScoringFigureSide; away: ScoringFigureSide };
export function buildScoringFigure(input: {
  awayScore: number | null;
  awayTeamId: string;
  events: MatchEventRow[];
  homeScore: number | null;
  homeTeamId: string;
  status: MatchStatus;
}): ScoringFigureData | null;
```

`MatchEventRow` は `lib/db/queries/match-events.ts`、`MatchStatus` は `lib/format/status.ts` の既存の型。

### 配色の規則（`resolveMatchKits`）

- **明度と対比**: WCAG の相対輝度とコントラスト比を使う
- **「近い」の定義**: 2 色の OKLab 距離が `0.2` 未満、または両方の OKLab の L が `0.3` 未満（黒と濃紺）
- **入れ替え**: 両チームの `ground` が近いときだけ行う。順に試し、最初に近くなくなった組を使う
  1. アウェイの `ground` と `accent` を入れ替える
  2. ホームの `ground` と `accent` を入れ替える（アウェイは元のまま）
- 入れ替え後の色で次を決める:
  - `nameColor`: `accent` と `ground` の対比が 4.5 以上なら `accent`。未満なら `#17191f` と `#ffffff` のうち `ground` との対比が高い方
  - `ballTextColor`: `accent` に対して `#17191f` の対比が `#ffffff` より高ければ `#17191f`、そうでなければ `#ffffff`
  - `ballStroke`: `ballTextColor` が `#17191f` なら `accent`、`#ffffff` なら `#ffffff`
  - `lineColor`: `ground` と紙 `#f5f2eb` の対比が 2 以上なら `ground`。未満で、`accent` と紙の対比が 3 以上なら `accent`。どちらでもなければ `#20232a`
- `dashAwayLine`: 両チームの `lineColor` が近ければ `true`
- **未登録の slug**: `{ ground: "#475467", accent: "#ffffff", label: null }` として同じ規則にかける。例外は投げない

設計時の計算では、91 チームの全 8,190 通り（ホームとアウェイの順を区別）で必ず解ける。手順 1 が 1,968 通り、手順 2 は `racing-92`（ホーム）対 `bayonne` を含む 2 通り。

### 図のデータの規則（`buildScoringFigure`）

`null` を返す（＝図を出さず、今の表示のまま）条件:

- `status` が `finished` 以外、得点のどちらかが `null`、`events` が空
- 両チーム以外の `teamId` が混ざっている
- イベントの合計が最終スコアと合わない。判定は既存の `computeEventPointTotals` と `eventTotalsMatchFinalScore`（`lib/ingestion/event-integrity.ts`）を使い、**新しい判定を作らない**
- コンバージョンの数が、ペナルティトライを除いたトライの数より多い

並べ方:

- `minute` の昇順。`null` は最後。同じ分は入力の順を保つ
- `kicks` は `penalty_goal` と旧表記 `penalty`（どちらも `penalty_goal` として扱う）を先に、`drop_goal` を後に置く
- カード類と未知の種別は無視する

コンバージョンとトライの対応（DB に結び付きが無いので推定する）:

- 同じチームのコンバージョンを時刻順に見て、時刻が同じか前で、まだ対応していないトライのうち**一番新しいもの**に付ける
- 該当が無い、またはコンバージョンの `minute` が `null` のときは、まだ対応していない一番古いトライに付ける
- ペナルティトライには付けない

## UI サーフェス

### 図（`components/scoring-figure.tsx`）

SVG の `viewBox` は `0 0 900 620`、`preserveAspectRatio="xMidYMid slice"`。1024px 以上で wide、未満で narrow を出す。2 つとも HTML に入れて CSS で片方を `display: none` にする（画面幅を JS で測らない）。

| 項目 | wide | narrow |
|---|---|---|
| ポストの内側の半分の幅 | 180 | 108 |
| トライラインの y | 392 | 336 |
| ポスト上端の y | 58 | 58 |
| チーム名の中心（中央からの距離） | 90 | 84 |
| キックの横位置（中央からの距離） | 32, 88, 144 | 27, 76 |
| キックの 1 行目の y / 行の間隔 | 90 / 56 | 86 / 44 |
| トライの 1 行の数 / 1 個目の距離 / 横の間隔 | 7 / 34 / 56 | 3 / 30 / 52 |
| トライの 1 行目（トライラインから） / 行の間隔 | 34 / 58 | 26 / 60 |
| 球の横半径（縦は 0.7 倍、−18 度回転） | 26 | 23 |
| 置ける数（1 チーム） | キック 6、トライ 14 | キック 6、トライ 9 |

- クロスバーは `トライラインの y − 内側の幅 × 3 / 5.6`（実物の高さ 3.0m、内側 5.6m の比）。この比を変えない
- ポールとクロスバーは中央で色が分かれ、それぞれのチームの `accent` で塗る
- 芝 `#2c6344`、トライライン `#f5f2eb`、スコアの帯 `#17191f` に白の Outfit 700。球の数字と印の文字は 22、スコアは 80（`viewBox` の単位）
- 球の中は分だけ（`12`）。`minute` が `null` なら `–`
- 球の下の印: DG は `DG`（そのチームの `accent`）、コンバージョン成功のトライは `+2`、ペナルティトライは `PT`（どちらも `#ffcf5c`）
- **入りきらないとき**: 最後の枠を球の代わりに `ほか{n}` の文字にする。`n` は置けなかった数で、その枠に入るはずだった 1 個を含む。キックは DG を残し、後ろの PG から省く。wide と narrow で別々に数える
  - 英語ページでは `+{n} more` と表示する（例: `+3 more`）。
- チーム名は `label`。`null` のときと英語ページでは `shortCode`
- 図の外側に `1px` の `--color-ink` の線（地が白いチームのため）
- 図に動きは付けない

読み上げ: 各 SVG に `role="img"` と `aria-label`。両チームの正式名と得点、チームごとに種別と分を日本語の文で入れる（例: `ニュージーランド11、南アフリカ12。ニュージーランドはペナルティゴール17分・38分、トライ58分。南アフリカはペナルティゴール3分・13分・19分・34分。`）。省いた得点も含める。英語ページは英語の文にする。

### 見出し（日本語ページだけ）

図の右に縦書きで置く。**LLM を使わず、スコアだけから決める。**

- 1 行目（右）: 勝者の `label`（`null` なら `shortCode`）。2 行目: `{点差}点差で勝利`
- 引き分けは `引き分け` の 1 行
- 半角の連続する 2 文字以下（`NZ`、`38`）は縦中横。3 文字以上の英字は `text-orientation: mixed`
- `--font-heading` 相当（Shippori Mincho B1）800、`font-size: clamp(36px, 11.3vw, 84px)`、行の高さ 1.22
- `<h1>` は今の `sr-only` のまま 1 つだけにし、見出しは `<p>` にする

図の高さは `min-height: clamp(360px, 50vw, 620px)` で、見出しの方が長ければ伸びる。左右が切れないよう、図の横 ÷ 縦は wide で 1.3 以上、narrow で 0.53 以上を保つ（足りなければ高さを下げる）。

### `MatchHeader` への組み込み

`MatchHeader` と `MatchDetailHeader` に `scoring?: ScoringFigureData | null` を足す。`app/matches/[id]/page.tsx` と `app/matches/[id]/en/page.tsx` がサーバー側で `buildScoringFigure` を呼んで渡す。追加の DB 問い合わせはしない（`events` は両ページとも取得済み）。

`scoring` が `null` または未指定: 今の構造のまま（色だけ新しい配色になる）。

`scoring` があるとき、上から順に:

1. 大会名・節、日本時間、会場の帯（紙の地、上に二重線、下に細線）
2. 図と見出し
3. 図の読み方の 1 行（下記）
4. 両チームページへのリンク
5. スコアを隠すボタン、現地時間、視聴方法、YouTube 検索、対戦成績。今ある要素・リンク先・表示条件・計測を保ち、紙の地で読める色に変える

2 と 3 は結果が分かるので `data-spoiler-content="scoring-figure"` を付ける（今の CSS がそのまま隠す）。

図の読み方: `ポールの間がペナルティゴール、芝の上がトライ。数字は決めた時刻（分）。位置はイメージ。` を基本とし、DG があれば「（DGはドロップゴール）」、`+2` があれば「（+2はコンバージョン成功）」、PT があれば「（PTはペナルティトライ、7点）」を足す。英語ページは同じ内容の英文。

### スコアを隠す設定

`scoring` があるとき、今のスコア帯（国旗・チーム名・`SpoilerScore`）も `data-spoiler-fallback` を付けて HTML に残す。

- 普段は `display: none`
- `html[data-spoiler-guard="on"]` かつ `[data-match-spoiler="finished"]:not([data-match-revealed="true"])` の中だけ表示する
- 「スコアを表示」を押すと、帯が消えて図が出る。JS の読み込み前でも図が一瞬見えないこと（今と同じく CSS だけで切り替える）
- `id="broadcasts"`、`<h1>`、視聴方法を 2 つ出さない
- 帯の中のスコアの数え上げは、隠れている間に動かさない

### 得点推移グラフ

- 線は階段状（得点した分まで水平、そこで垂直）。0 分から `maxMinute` まで引く。今の斜めの線は、点が少しずつ入ったように見えるので改める
- 色は `resolveMatchKits` の `lineColor`。`dashAwayLine` ならアウェイを破線にし、凡例も破線にする
- 今の黒い縁取りの線はやめる
- 点に触れたときの表示、軸、80 分の線は残す

## LLM 連携

なし。呼び出し・プロンプト・キャッシュに変更なし。費用の増減なし。

## 受け入れ条件

配色:

1. 91 の slug すべてが下の表のとおり登録され、値が 6 桁の hex。`tests/format/team-identity.test.ts` の `productionTeamSlugs` に登録漏れが無い
2. 91 チームの全 8,190 通りで、`resolveMatchKits` の結果の `ground` どうしが「近い」に当たらない
3. 個別の期待値:
   - `new-zealand` 対 `south-africa`: 入れ替えなし、`dashAwayLine` は false
   - `wales` 対 `japan`: 日本が地 `#ffffff`・2色目 `#bf1a2f`、破線
   - `japan` 対 `wales`: ウェールズが地 `#ffffff`・2色目 `#c8102e`
   - `honda-heat` 対 `ricoh-black-rams`: BR東京が地 `#ffffff`・2色目 `#000000`、破線
   - `racing-92` 対 `bayonne`: ラシン92が地 `#12305e`・2色目 `#8fcdec`、バイヨンヌは元のまま
   - `argentina` の `nameColor` は `#17191f`
   - 未登録 slug どうし: 例外なし、片方の地が `#ffffff`
4. `getTeamColor`・`getTeamStripeColors` の既存テストの期待値を変えずに通る。`/api/v1/*` の応答の色が変わらない

図のデータ:

5. 次の入力で、参照 SVG と同じ球と印になる
   - 決勝 NZ 11–12 南アフリカ: NZ の PG 17・38、T 58（+2 なし）。南アフリカの PG 3・13・19・34
   - 準決勝 アルゼンチン 6–44 NZ: アルゼンチンの PG 5・35。NZ の PG 38、T 11・17・40・42・49・62・73、コンバージョン 12・43・50 → `+2` は 11・42・49
   - 準決勝 イングランド 15–16 南アフリカ: イングランドの PG 2・10・24・38、DG 53。南アフリカの PG 21・35・78、T 69（+2）
6. `null` を返す条件を 1 つずつ試し、すべて `null`。イベントが最終スコアと 3 点ずれた試合では図も見出しも出ず、今のスコア帯と「得点経過は確認中です」の文が出る
7. ペナルティトライ 1 本（7 点）の試合で、`PT` が付き `+2` は付かない
8. `minute` が `null` のトライとコンバージョンを含む、合計が合う試合で、例外なく `–` の球が最後に出る
9. PG 7・DG 1 の試合で、キックは球 5 個（うち DG 1）と `ほか3`。トライ 15 本で wide は球 13 個と `ほか2`、narrow は球 8 個と `ほか7`。`aria-label` には全部入る

表示:

10. 勝者と点差の見出しが、ホーム勝ち・アウェイ勝ち・引き分けで正しい。英語ページには見出しが出ない
11. スコアを隠す設定がオンのとき、図・見出し・読み方の行が `display: none`、スコア帯と「スコアを表示」が見える。押すと入れ替わる。オフのときは帯が `display: none`。`web-spoiler-guard.test.tsx` の既存の期待を弱めない
12. `scoring` があるとき、`<h1>` が 1 つ、`id="broadcasts"` が 1 つ以下、両チームページへのリンクが見える状態で 1 つずつある
13. 予定・進行中・中止の試合は、色以外の表示が今と同じ
14. グラフの線が階段状で、ウェールズ 対 日本ではアウェイが破線。`score-graph.test.tsx` の色の期待値（オーストラリアの `255, 215, 0`）は新しい線の色 `#00432f` に直す
15. 幅 320・360・390・768・1023・1024・1280px で、球・印・チーム名・見出しが切れず、横スクロールが出ない。図の中の文字は実寸 12px 以上。3 桁得点（例 `145`）と 7 文字のチーム名でも同じ
16. `prefers-reduced-motion` とスコアの数え上げの今の挙動を保つ
17. `pnpm tsc --noEmit`・`pnpm lint`・`pnpm test`・`pnpm build` が通り、CI が緑

壊して落ちる確認（変更は戻す）: 入れ替えの手順 2 を消すと 2 と 3 が落ちる。`data-spoiler-content` を外すと 11 が落ちる。得点の照合を外すと 6 が落ちる。

### Owner が見て決めるもの（マージ前）

PR に次の画面を貼る。幅 390 と 1280 で、決勝（NZ 対 南アフリカ）、イングランド 対 南アフリカ、リーグワンの実際の終了試合 2 つ（うち 1 つは色の入れ替えが起きる組）、スコアを隠した状態、得点が合わない試合。**Owner の確認が済むまでマージしない。**

## 競合とマージ順

前提になる PR は無い。`components/match-header.tsx`・`components/score-graph.tsx`・`components/match-events-section.tsx`・`app/matches/[id]/**`・`app/globals.css` を触る別の PR があれば、先に入った方に合わせる。1 本の PR が大きくなる場合は、(1) 配色と図のデータの関数、(2) 表示、の順に 2 本に分けてよい。

## 配色の表

色は公式の指定値ではない。

- **リーグワン**: 2026-27 の 1st ジャージの公開画像から読み取った（2027-01-01）。S東京ベイ・トヨタ・神戸・BL武蔵は写真の照明を見込んで調整した。BR東京は写真では濃いグレーだが、チーム名に合わせて黒にした。東京SG の画像は 1st と明記が無い
- **そのほか**: 目で合わせた値。国代表は本番で見て違えば直す
- **トップ14・プレミアシップ・URC**: 更新を終えた大会（D038・D040）だが、過去の試合ページは残るので入れる。色の精度の確認はしない

#### 国代表

| slug | 図の名前 `label` | 地 `ground` | 2色目 `accent` |
|---|---|---|---|
| `new-zealand` | NZ | `#000000` | `#ffffff` |
| `south-africa` | 南アフリカ | `#00553b` | `#ffb81c` |
| `australia` | 豪州 | `#ffb81c` | `#00432f` |
| `argentina` | アルゼンチン | `#74acdf` | `#ffffff` |
| `england` | イングランド | `#ffffff` | `#c8102e` |
| `ireland` | アイルランド | `#00804c` | `#ffffff` |
| `france` | フランス | `#1f3f93` | `#ffffff` |
| `scotland` | スコットランド | `#14264a` | `#ffffff` |
| `wales` | ウェールズ | `#c8102e` | `#ffffff` |
| `italy` | イタリア | `#0a68b8` | `#ffffff` |
| `japan` | 日本 | `#bf1a2f` | `#ffffff` |
| `fiji` | フィジー | `#ffffff` | `#000000` |
| `samoa` | サモア | `#0b3c8f` | `#ffffff` |
| `tonga` | トンガ | `#b3081f` | `#ffffff` |
| `georgia` | ジョージア | `#8a1a2b` | `#ffffff` |
| `usa` | アメリカ | `#1b2a52` | `#ffffff` |
| `canada` | カナダ | `#d3122a` | `#ffffff` |
| `uruguay` | ウルグアイ | `#6fb7e4` | `#000000` |
| `chile` | チリ | `#cf1f2b` | `#ffffff` |
| `portugal` | ポルトガル | `#a8101f` | `#ffffff` |
| `spain` | スペイン | `#b8141f` | `#ffc72c` |
| `romania` | ルーマニア | `#ffd100` | `#002b7f` |
| `namibia` | ナミビア | `#0a3a82` | `#ffffff` |
| `hong-kong-china` | HK China | `#c4122c` | `#ffffff` |
| `zimbabwe` | ジンバブエ | `#00693c` | `#ffffff` |

#### リーグワン

| slug | 図の名前 `label` | 地 `ground` | 2色目 `accent` |
|---|---|---|---|
| `saitama-wild-knights` | 埼玉 | `#034c8d` | `#ffffff` |
| `kubota-spears` | S東京ベイ | `#f05a22` | `#ffffff` |
| `toyota-verblitz` | トヨタV | `#12422a` | `#d6c27a` |
| `tokyo-suntory-sungoliath` | 東京SG | `#e9a745` | `#000000` |
| `kobelco-kobe-steelers` | 神戸S | `#b3202e` | `#ffffff` |
| `toshiba-brave-lupus` | BL武蔵 | `#e31b23` | `#ffffff` |
| `urayasu-d-rocks` | 浦安DR | `#2d3652` | `#ffffff` |
| `canon-eagles` | 横浜E | `#d70b1f` | `#000000` |
| `mitsubishi-dynaboars` | 相模原DB | `#015926` | `#ffffff` |
| `ricoh-black-rams` | BR東京 | `#000000` | `#ffffff` |
| `shizuoka-blue-revs` | 静岡BR | `#1948d3` | `#ffffff` |
| `honda-heat` | 栃木H | `#000000` | `#e60013` |

#### プレミアシップ

| slug | 図の名前 `label` | 地 `ground` | 2色目 `accent` |
|---|---|---|---|
| `bath` | バース | `#123e7c` | `#ffffff` |
| `bristol-bears` | ブリストル | `#0b1f3a` | `#ffffff` |
| `exeter-chiefs` | エクセター | `#000000` | `#ffffff` |
| `gloucester` | グロスター | `#b5122b` | `#ffffff` |
| `harlequins` | クインズ | `#4a2a22` | `#8fd0ee` |
| `leicester-tigers` | レスター | `#00573f` | `#ffffff` |
| `newcastle-falcons` | ニューカッスル | `#0f1e46` | `#ffffff` |
| `northampton-saints` | セインツ | `#00563b` | `#ffc72c` |
| `sale-sharks` | セール | `#14489c` | `#ffffff` |
| `saracens` | サラセンズ | `#000000` | `#ee2737` |

#### スーパーラグビー・パシフィック

| slug | 図の名前 `label` | 地 `ground` | 2色目 `accent` |
|---|---|---|---|
| `blues` | ブルーズ | `#0a4ea2` | `#ffffff` |
| `chiefs` | チーフス | `#000000` | `#ffc72c` |
| `crusaders` | クルセイダーズ | `#c8102e` | `#000000` |
| `highlanders` | ハイランダーズ | `#10264f` | `#ffc72c` |
| `hurricanes` | ハリケーンズ | `#ffd100` | `#000000` |
| `brumbies` | ブランビーズ | `#0b1f47` | `#ffffff` |
| `force` | フォース | `#0a5cab` | `#ffc72c` |
| `reds` | レッズ | `#7a1432` | `#ffffff` |
| `rebels` | レベルズ | `#13294b` | `#ffffff` |
| `waratahs` | ワラターズ | `#7cc4ea` | `#10264f` |
| `fijian-drua` | ドルア | `#4fb3e0` | `#10264f` |
| `moana-pasifika` | モアナ | `#007c80` | `#f0e2c4` |

#### トップ14・プロD2

| slug | 図の名前 `label` | 地 `ground` | 2色目 `accent` |
|---|---|---|---|
| `toulouse` | トゥールーズ | `#000000` | `#ee2737` |
| `toulon` | トゥーロン | `#d0112b` | `#000000` |
| `bordeaux-begles` | ボルドー | `#651b36` | `#ffffff` |
| `la-rochelle` | ラ・ロシェル | `#000000` | `#ffd100` |
| `clermont` | クレルモン | `#ffcf00` | `#10306b` |
| `racing-92` | ラシン92 | `#8fcdec` | `#12305e` |
| `stade-francais` | スタッド | `#ef4a9b` | `#10204a` |
| `lyon` | リヨン | `#cf1228` | `#000000` |
| `montpellier` | モンペリエ | `#0c2f6b` | `#ffffff` |
| `castres` | カストル | `#1b62b5` | `#ffffff` |
| `bayonne` | バイヨンヌ | `#6db9e4` | `#ffffff` |
| `pau` | ポー | `#00553f` | `#ffffff` |
| `perpignan` | ペルピニャン | `#93b4d2` | `#a50f20` |
| `vannes` | ヴァンヌ | `#14509e` | `#ffffff` |
| `grenoble` | グルノーブル | `#c8142d` | `#ffffff` |
| `us-montauban` | モントーバン | `#007a3d` | `#000000` |

#### URC

| slug | 図の名前 `label` | 地 `ground` | 2色目 `accent` |
|---|---|---|---|
| `leinster` | レンスター | `#0a3fa0` | `#ffffff` |
| `munster` | マンスター | `#c8102e` | `#ffffff` |
| `ulster` | アルスター | `#ffffff` | `#c8102e` |
| `connacht` | コノート | `#007a4a` | `#ffffff` |
| `glasgow-warriors` | グラスゴー | `#000000` | `#6cc5ea` |
| `edinburgh` | エディンバラ | `#14264a` | `#f58a4b` |
| `cardiff` | カーディフ | `#79b9e2` | `#000000` |
| `ospreys` | オスプレイズ | `#000000` | `#ffffff` |
| `scarlets` | スカーレッツ | `#cf1020` | `#ffffff` |
| `dragons` | ドラゴンズ | `#f5a11a` | `#000000` |
| `benetton` | ベネトン | `#006b3f` | `#ffffff` |
| `zebre` | ゼブレ | `#14285a` | `#ffd100` |
| `bulls` | ブルズ | `#6fbce8` | `#10264f` |
| `lions` | ライオンズ | `#c9182b` | `#ffffff` |
| `sharks` | シャークス | `#000000` | `#ffffff` |
| `stormers` | ストーマーズ | `#123f8c` | `#ffffff` |

## 未解決の質問

なし。次の 2 つは既定どおりに進める（2027-01-01、Owner がこの仕様のマージを承認）。

1. **見出しの文言**: 見本の「一点差で連覇」のような見出しは、今のデータからは作れない。既定は、点差だけで決まる「1点差で勝利」。記事の生成時に見出しも作る案は LLM の出力と QA が増えるので、別の仕様にする
2. **色を変える範囲**: 既定は試合ページだけ。試合カードやアプリまでそろえるのは、本番で見てから決める
