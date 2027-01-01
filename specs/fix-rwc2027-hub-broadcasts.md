# RWC 2027 ページの視聴方法を、登録済みの放送情報から出す

## 背景

`/c/rwc/2027` は「日本国内の放送予定は未発表です」を 2 か所（FAQ 構造化データと「日本での視聴方法」欄）に直書きしている。2026年12月に国内の放送・配信が発表されたため、この文は誤りになった。

| サービス | 範囲 | 根拠 |
|---|---|---|
| DAZN | 全52試合をライブ配信 | https://dazngroup.com/press-room/1209/ |
| J SPORTS（テレビ） | 全52試合を**録画**放送（試合当日夜以降）。オンデマンド配信は無い | https://www.jsports.co.jp/press_release/page/372/ （2026-12-18） |

大会単位の放送情報を出す仕組み（`competition_broadcasts`、`specs/feat-competition-default-broadcasts.md`）は本番にあり、行を入れれば試合ページ・h2h・チームページ・API には出る。RWC のページだけが専用の実装（`app/c/rwc/2027/page.tsx`）で、この仕組みを読んでいない。

## スコープ

対象: `app/c/rwc/2027/page.tsx` とそのテスト、`tests/app/competition-search-snippets.test.ts`。

対象外:
- 地上波の案内。DAZN の記事に「日本代表戦の全試合を含む20試合以上」とあるが、局と試合が未確定なので書かない
- DAZN の料金・プラン（RWC 向けは未発表）
- `lib/format/season-summary.ts`、`lib/db/queries/match-broadcasts.ts`、`components/match-header.tsx`、大会ガイド本文
- DB・マイグレーション（行の追加は下の SQL を Owner が実行する）

## データモデル変更

なし。

## API サーフェス

変更なし。

## UI サーフェス

### 1. ページ本体

`matches` を取得した後に `getMatchBroadcastsForMatches(matches.map((m) => m.id))`（`@/lib/db/queries/match-broadcasts`）を呼び、結果を `getSeasonBroadcastGuide`（`@/lib/format/season-summary`）に渡す。`app/c/[competition]/[season]/page.tsx` の 613・646・753・1149 行付近と同じ使い方。

- FAQ「ラグビーワールドカップ2027はどこで見られますか？」の `answer` を `seasonBroadcastGuide.answer` にする
- 「日本での視聴方法」欄の本文も同じ `answer` にする
- `services.length > 0` のとき、本文の下にサービスごとのリンクを並べる（リンク文字は `serviceName`、`href` は `url`、`target="_blank"`、`rel="noopener noreferrer"`、高さ 44px 以上）。見た目は同じ欄の既存リンク（アクセント色・下線）に合わせ、新しい色や部品を作らない
- 「大会公式サイト」リンクは、行の有無にかかわらず残す（`RWC2027_OFFICIAL_URL`）
- 文言「未発表」を、このファイルから無くす

行が下の SQL どおりのときの `answer`（日付は `verified_at` の JST）:
`このシーズンはDAZN・J SPORTS（録画放送）で全試合を視聴できます（1月1日確認）。試合ごとのチャンネルや配信ページは各サービスの番組表でご確認ください。`

行が 0 件のときは、`getSeasonBroadcastGuide` の既存の文（「このシーズンの放送・配信情報は確認中です。…」）になる。

### 2. メタデータ

`generateMetadata` の `description` の末尾に `formatCompetitionBroadcastSentence(broadcastsByMatch)` を足す（null なら今と完全に同じ文字列）。
- 試合が 0 件なら放送のクエリを呼ばない
- 放送のクエリだけが失敗したときは、`console.error("[rwc-2027-metadata] Failed to load broadcasts", error)` を出し、放送の文を省く。日本代表戦の文は残す（`listMatchesForCompetition` の try/catch とは分ける）
- `title` は変えない

## LLM 連携

なし。

## 受け入れ条件

1. 放送の行が DAZN と「J SPORTS（録画放送）」の 2 件（`scope: "competition"`）のとき、FAQ の構造化データの該当 `text` と「日本での視聴方法」欄の両方に、上の `answer` と同じ文が出る
2. 1 のとき、2 つのサービス名のリンクがあり、`href` が渡した `url` と一致する。「大会公式サイト」リンクも残る
3. 行が 0 件のとき、両方に「このシーズンの放送・配信情報は確認中です。」が出て、サービスのリンクは 0 個
4. `grep -n '未発表' app/c/rwc/2027/page.tsx` の出力が 0 行（終了コード 1）
5. メタデータ: 行ありで `description` が `…確認できます。` の直後に `DAZN・J SPORTS（録画放送）で全試合を視聴できます（1月1日確認）。` を続ける。行なし・試合 0 件・試合クエリ失敗は、既存テストの期待値と完全一致。放送クエリだけの失敗では、日本代表戦の文が残り、ログが 1 回出る
6. `tests/app/rwc2027-hub-page.test.tsx:266` の「未発表」の期待値は、条件 3 の文に更新する。それ以外の既存の期待値は変えない（放送クエリのモック追加はよい）
7. **壊して落ちる確認**（PR 本文に出力を貼り、変更は戻す）: FAQ の `answer` だけを元の直書きに戻す → 条件 1 のテストが落ちる
8. `pnpm tsc --noEmit`・`pnpm lint`・`pnpm test`・`pnpm build` が通り、CI が緑

## 本番操作（Owner が Supabase の SQL エディタで実行）

コードのマージを待たずに実行してよい（試合ページには先に出る）。INSERT だけで、既存の行は変えない。

- RWC は「全試合」の発表があるので大会単位の 2 行
- Six Nations 2027 は、WOWOW の予定表（https://www.wowow.co.jp/sports/rugby/ ）に載っている第1〜3節の 9 試合だけを、試合単位で入れる（テレビ 9 行＋WOWOWオンデマンド 9 行）。「全15試合」という 2027 年の記載は確認できないため、大会単位では入れない

```sql
insert into public.competition_broadcasts
  (competition_id, service_name, url, kind, display_order, source_url)
select c.id, v.service_name, v.url, v.kind, v.display_order, v.source_url
from public.competitions c
cross join (values
  ('DAZN', 'https://www.dazn.com/ja-JP/', 'streaming', 0,
   'https://dazngroup.com/press-room/1209/'),
  ('J SPORTS（録画放送）', 'https://www.jsports.co.jp/rugby/worldcup/', 'tv', 10,
   'https://www.jsports.co.jp/press_release/page/372/')
) as v(service_name, url, kind, display_order, source_url)
where c.slug = 'rwc-2027'
on conflict (competition_id, service_name) do nothing;

with listed(home, away, channel) as (values
  ('ireland', 'england', 'WOWOWライブ'),
  ('scotland', 'italy', 'WOWOWライブ'),
  ('france', 'wales', 'WOWOWプライム'),
  ('italy', 'ireland', 'WOWOWライブ'),
  ('scotland', 'wales', 'WOWOWライブ'),
  ('england', 'france', 'WOWOWプライム'),
  ('wales', 'ireland', 'WOWOWライブ'),
  ('england', 'italy', 'WOWOWライブ'),
  ('france', 'scotland', 'WOWOWライブ')
), target as (
  select m.id, l.channel
  from listed l
  join public.teams h on h.slug = l.home
  join public.teams a on a.slug = l.away
  join public.matches m on m.home_team_id = h.id and m.away_team_id = a.id
  join public.competitions c on c.id = m.competition_id
  where c.slug = 'six-nations-2027'
)
insert into public.match_broadcasts
  (match_id, service_name, url, kind, display_order, source_url)
select t.id, s.service_name, 'https://www.wowow.co.jp/sports/rugby/', s.kind,
       s.display_order, 'https://www.wowow.co.jp/sports/rugby/'
from target t
cross join lateral (values
  (t.channel, 'tv', 0),
  ('WOWOWオンデマンド', 'streaming', 1)
) as s(service_name, kind, display_order)
on conflict (match_id, service_name) do nothing;

select 'rwc' as item, count(*) from public.competition_broadcasts b
  join public.competitions c on c.id = b.competition_id where c.slug = 'rwc-2027'
union all
select 'six-nations', count(*) from public.match_broadcasts b
  join public.matches m on m.id = b.match_id
  join public.competitions c on c.id = m.competition_id where c.slug = 'six-nations-2027';
```

期待する結果: `rwc` が 2、`six-nations` が 18。

## 運用

- Six Nations の第4〜5節は、WOWOW の予定表に載ってから足す
- RWC の地上波は、局と試合が発表されたら試合単位で足す。**試合単位の行がある試合には大会単位の行が出なくなる**ので、そのとき DAZN と J SPORTS の行も同じ試合に入れる

## 未解決の質問

なし。
