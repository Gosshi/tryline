# カレンダー購読の作り直しと入口の追加

## 背景

Owner の目的は、カレンダーページの訪問と再訪を増やすこと（2027-01-01）。

- 2026-11-09〜12-19 の訪問者 1,172 人のうち、再訪は 69 人（`docs/research/2026-12-site-viability-brief.md`）
- 購読機能は 2026-07 からあるが、2026-08-10 の記録では購読ゼロ（`docs/notes/2026-08-10-acquisition-plans.md`）

今の購読の問題（2027-01-01 にコードで確認）:

1. ボタンが `webcal:` リンクだけ。iPhone と Mac 向けで、Google カレンダーには直接つながらない。読者の 63% は Windows のデスクトップ（D019、2026-08 の集計）
2. 終わった試合を購読データから除いている。予定ごと消え、結果や記事へ戻るリンクが残らない
3. 全大会か大会ごとしか選べない。日本代表だけ、応援チームだけの購読ができない
4. `/calendar` の購読ボタンは計測していない。購読データのリンクから戻ってきた人も区別できない
5. 中止の試合も「確定」として配信している
6. 検索から人が来る対戦成績（H2H）とチームのページに、カレンダーへの入口が無い

## スコープ

対象:

1. チーム別の購読データ（`team-<slug>.ics`）を足す
2. 購読データの中身（終了後 14 日残す、視聴先、計測用リンク、中止）を直す
3. 購読ボタンを作り直し、5 か所で使う
4. `/calendar` の題名と説明を、国内・代表も探せる言葉にする

対象外:

- トップページ、OG 画像（別の仕様で扱う）
- メール、Web Push、アプリの通知、会員登録
- 試合 1 つだけをカレンダーに入れる機能
- X の投稿の自動化
- 撤退した大会の購読データ（今と同じく試合は入らない）
- `/api/v1/*`、iOS アプリ、英語ページ

`specs/feat-competition-hub-calendar-subscription.md` のうち、大会ページのボタンの文言、リンク先、計測の名前はこの仕様で置き換える。

## データモデル変更 / LLM 連携

なし。

## API サーフェス

### `GET /api/calendar/[feed]`

| `feed` | 中身 | 題名 |
|---|---|---|
| `all.ics` | 全試合（今と同じ） | `Tryline 全大会 試合予定`（今と同じ） |
| `<大会の slug>.ics` | その大会（今と同じ） | 今と同じ |
| `team-<チームの slug>.ics` | ホームかアウェイがそのチームの試合 | `Tryline <チームの表示名> 試合予定` |

- チームは `getTeamBySlug` で確かめる。無ければ 404 と `{ "error": "team_not_found" }`
- チームはあるが試合が無いときは、200 で空のカレンダーを返す。日程が決まれば自動で入る
- 取得範囲は「今の 14 日前」から「今の 370 日後」まで。終わった試合も含める
- `Cache-Control` は今のまま。DB エラーは今と同じく 500 にする（空のカレンダーを返すと、購読者の予定が消えるため）

### 予定 1 件の中身（`lib/calendar/ical.ts`）

- `UID`・開始・終了・時刻未定の扱いは**変えない**。変えると、購読中の予定が二重になる
- `DESCRIPTION` は次の行を順に入れる。無い行は省く
  1. 大会名
  2. `会場: …`
  3. `視聴: J SPORTS、DAZN`（`getMatchBroadcastsForMatches` のサービス名。重複を除き `displayOrder` 順。取得は 1 回にまとめ、試合ごとに問い合わせない）
  4. リンク。終了前は `試合ページ: <URL>`、終了後は `結果と振り返り: <URL>`
- **点数・勝敗・記事の題名を入れない。** 録画で見る人に結果が見えてしまうため
- 試合ページの URL（`URL` と `DESCRIPTION` の両方）に `?utm_source=calendar_feed&utm_medium=ical&utm_campaign=<feed から .ics を除いた値>` を付ける
- `status` が `cancelled` なら `STATUS:CANCELLED` にし、題名の頭に `【中止】` を付ける。`postponed` は題名の頭に `【延期】` を付け、`STATUS:TENTATIVE`。ほかは今と同じ `CONFIRMED`
- カレンダー全体に `REFRESH-INTERVAL;VALUE=DURATION:PT6H` と `X-PUBLISHED-TTL:PT6H` を足す。実際の更新間隔は Google などのサービス側が決める

視聴先の取得に失敗したときは、その行だけ省いて配信を続け、`console.error` に 1 回出す。

### 購読リンクの作り方（`lib/calendar/subscribe.ts`）

```ts
export function getCalendarSubscribeLinks(feed: string): {
  google: string;
  apple: string;
  url: string;
};
```

- `url`: `${SITE_URL}/api/calendar/<feed>.ics`
- `apple`: `url` の `https:` を `webcal:` に変えたもの
- `google`: `https://calendar.google.com/calendar/r?cid=` ＋ `encodeURIComponent(apple)`

## UI サーフェス

### 購読ボタン（`components/calendar-subscribe.tsx`、client）

`components/competition-calendar-links.tsx` を置き換える。大会ページの古い部品は消す。

- 見出し。例: `日本代表の試合を、自分のカレンダーに自動で入れる`
- 補足: `日程の変更も自動で反映されます。登録は無料で、会員登録はいりません。`
- ボタン 3 つ: `Google カレンダー`（主）、`iPhone・Mac`、`URL をコピー`
- Google は新しいタブで開く（`rel="noopener noreferrer"`）
- 小さい字の注意: `Google カレンダーはパソコンから登録してください。登録するとスマホにも出ます。`
- コピーできたら `コピーしました` を `role="status"` で出す。失敗したら URL を選択できる入力欄で見せる
- `compact` では、見出しを `summary` にした `<details>` にし、開くまでボタンを見せない。キーボードで操作でき、押せる高さは 44px 以上

計測は今の `trackCtaClick` を使う。失敗しても操作を止めない。

| 項目 | 値 |
|---|---|
| `cta_id` | `calendar_subscribe_google` / `calendar_subscribe_apple` / `calendar_subscribe_copy` |
| `cta_location` | `calendar` / `hub_hero` / `team_page` / `h2h` / `match_detail` |
| `destination` | `calendar_subscription` |
| `label` | 購読データの名前（例 `team-japan`） |

古い `hub_calendar_subscribe`・`hub_calendar_ical_url` は使わない。

### 置く場所

| ページ | 購読データ | 出す条件と位置 |
|---|---|---|
| `/calendar` | 選べる（下記） | 週の表の下。今の「カレンダー購読」の枠を置き換え、`id="subscribe"` を付ける |
| 大会のシーズンページ | その大会 | 今と同じ位置、`compact`。撤退した大会と、全試合が終わった大会では出さない（登録しても空になるため） |
| チーム | そのチーム | 「次戦」の直後。今後の試合があるときだけ。無いときは出さない |
| H2H | 日本代表戦なら `team-japan` | 過去の対戦一覧の前、`compact`。日本代表が無い組では、ボタンの代わりに `/calendar` へのリンク |
| 試合（日本語） | 日本代表戦なら `team-japan`、ほかは大会 | 記事の後、選手一覧の前、`compact`。撤退した大会では出さない。日本代表戦以外は、その大会に次の試合が残っているときだけ |

`/calendar` の選び方:

- 最初は `日本代表`
- 選択肢は `日本代表`・`全大会`・`リーグワンのチーム`（12 チームの選択欄）。リーグワンの slug は `lib/calendar/subscribe.ts` に定数で置き、名前は `getTeamKitOrNull(slug).label` を使う
- 選ぶと見出しと 3 つのボタンの行き先が変わる。JavaScript が動かないときは日本代表のまま使える

週の表の上、週を移動するボタンの並びに `カレンダーに追加` を足し、`#subscribe` へ飛ばす。週の表より前に購読の枠そのものは置かない（`design.md` の First complete data unit）。

H2H の `/calendar` へのリンクは `TrackedLink` で、`cta_id: "h2h_calendar"`、`destination: "calendar"`。

### `/calendar` の題名

- `title`: `今週のラグビー日程・放送予定｜日本代表・リーグワン・海外（日本時間）`
- `description`: `今週のラグビーの試合を、日本時間のキックオフ時刻と視聴方法つきで一覧にしています。日本代表・リーグワン・シックス・ネーションズなど。自分のカレンダーへの自動登録もできます。`
- `h1` は今のまま。`canonical` と、週を指定したときの `noindex` も変えない

## 受け入れ条件

購読データ:

1. `team-japan.ics` に日本のホーム戦とアウェイ戦が入り、ほかの試合が入らない。題名にチーム名が入る
2. 存在しないチームは 404 と `team_not_found`。試合の無いチームは 200 で `VEVENT` が 0 件
3. 13 日前に終わった試合は 3 種類の購読データすべてに入り、15 日前の試合は取得範囲に入らない。終了後の説明に `結果と振り返り` がある
4. 終了した 28–22 の試合で、出力のどこにも点数・勝敗が無い
5. `UID`・`DTSTART`・`DTEND` が、終了前と終了後、変更前のコードの出力と同じ。時刻未定の既存テストが通る
6. 視聴先が 2 つの試合で `視聴:` の行に並び順どおり出る。0 なら行が無い。視聴先の取得が失敗しても 200 で、ほかの行は出る。配信側での視聴先の取得は 1 回の配信につき 1 回
7. 中止は `STATUS:CANCELLED` と `【中止】`、延期は `STATUS:TENTATIVE` と `【延期】`
8. リンクの `utm_campaign` が `all`・大会の slug・`team-japan` になる
9. 試合の取得が失敗したとき、空のカレンダーを 200 で返さない

画面:

10. 3 つのリンクが仕様の形と一致する。Google の `cid` を復号すると `webcal://` の URL に戻る
11. `/calendar` で日本代表 → 埼玉 → 全大会と選ぶと、見出しと 3 つの行き先が変わる。最初の HTML に日本代表のリンクがある
12. 置く場所の表の条件どおりに出る。日本 対 サモアの H2H は `team-japan`、イングランド 対 フランスの H2H は `/calendar` へのリンク。撤退した大会と、全試合が終わった大会では出ない
13. 3 つのボタンで、決めた値の `cta_click` が 1 回ずつ送られる。計測が例外を投げても移動とコピーができる
14. コピーの成功と失敗の両方で、決めた表示になる
15. 幅 320・390・768・1280px で、横スクロールと文字切れが無い
16. `pnpm tsc --noEmit`・`pnpm lint`・`pnpm test`・`pnpm build` が通り、CI が緑

壊して落ちる確認（変更は戻す）: 終了した試合を除く条件を戻すと 3 が落ちる。説明に点数を足すと 4 が落ちる。

直す既存テスト: `tests/app/calendar-ical-route.test.ts`（取得範囲）、`tests/app/calendar-page.test.tsx`（題名、購読の枠）、`tests/components/competition-calendar-links.test.tsx`（新しい部品のテストに置き換え）、`tests/app/season-page-ia.test.tsx`（購読リンク）。ほかにも食い違うテストがあれば、この仕様で意図した変更によるものだけ直し、PR に一覧を書く。

### Owner が確かめるもの

マージ前に、PR の画面（幅 390 と 1280）を見る: `/calendar` の購読の枠、大会、チーム（日本）、H2H（日本の組）、試合（日本）。

本番に出たあと、次を 1 回ずつ行う。自動テストでは Google と Apple の動きを確かめられないため。

1. パソコンの Google カレンダーで日本代表を登録し、試合が入る。スマホの Google カレンダーにも出る
2. iPhone で `iPhone・Mac` を押し、登録の画面が開く
3. 予定の説明のリンクから試合ページが開く

1 で登録画面が開かないときは、公開を続けたまま Google のボタンを `URL をコピー` に置き換える直しを出す。

## 測り方

本番に出た日から 28 日ごとに、GA4 で次を人数で見る。

- カレンダーの訪問: `/calendar` のユーザー数（前の 28 日と比べる）
- 登録しようとした人: `cta_click` の `calendar_subscribe_*`
- 戻ってきた人: `sessionSource = calendar_feed` のユーザー数

クリックは登録の完了を意味しない。

## 競合とマージ順

`app/matches/[id]/page.tsx`・`app/c/[competition]/[season]/page.tsx`・`app/h2h/[pair]/page.tsx`・`app/calendar/page.tsx` を触る別の PR があれば、先に入った方に合わせる。1 本で大きくなる場合は、(1) 購読データ、(2) ボタンと置く場所、の順に 2 本に分けてよい。

## 未解決の質問

なし。
