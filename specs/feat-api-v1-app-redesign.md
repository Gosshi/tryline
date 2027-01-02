# アプリのデザイン刷新に向けた `/api/v1` の項目追加

## 背景
iOS アプリを Web と同じ見た目（チームカラー、ゴールポストの図、得点図、節の帯）にそろえる。色の決め方や結果の見出しをアプリ側に写すと、Web を直すたびに食い違う。Web で使っている計算の結果を `/api/v1` から渡し、アプリは表示だけをする。

## スコープ
対象: `calendar`、`stories`、`competitions`、`competitions/[slug]/matches`、`matches/[id]`、`me/next-matches` への項目追加。
対象外: 既存の項目の変更・削除、順位表、記事本文、認証、アプリ側の画面（`tryline-mobile` の仕様書で扱う）。

## データモデル変更
なし。

## API サーフェス
型は `lib/api/v1/types.ts`。追加だけなので、公開中のアプリはそのまま動く。

- チーム（`V1TeamSummary`）: `kit`（対戦相手と見分けられるように `resolveMatchKits` で決めた色）、`badge_text`、`poster_name`
- 試合（`V1CalendarMatch`、`V1NextReadMatch`）: `round`、`round_name`、`venue_ja`
- `V1CalendarMatch.result_headline`: 結果の 1 行。`calendar` で終わった試合だけに入る。`stories` と大会の試合一覧では null
- 大会（`V1Competition`）: `teams`（色の帯）、`progress`（終わった節と全体の節）、`next_match`、`retired`
  - `teams`、`progress`、`next_match` は、更新を続けていて、終了日を過ぎていない大会だけに入る。過去の大会の試合は読み込まない
- 試合の詳細（`V1MatchDetail`）: `venue_ja`、`result_headline`、`score_facts`、`scoring_figure`、`publishes_articles`（試合ごとの記事を載せる大会か）
  - 得点の記録が最終スコアと合わない試合では、`score_facts` は空、`scoring_figure` は null

`result_headline`、`score_facts`、`scoring_figure` は結果が分かる項目。スコアを隠しているとき、アプリは表示も読み上げもしない。

## UI サーフェス
なし。Web の表示は変わらない（計算を `lib/format/score-facts.ts` と `lib/format/season-progress.ts` へ移すだけ）。

## LLM 連携
なし。

## 受け入れ条件
1. 既存の項目の名前・型・値が変わらない
2. 両チームの `kit` が、Web の `resolveMatchKits` と同じ色になる
3. 得点の記録がない試合の `result_headline` は点差の文になり、終わっていない試合では null になる
4. 記録と最終スコアが合わない試合で、得点図と数字を返さない
5. 終わった大会・更新を終えた大会・開かれなかった大会では、試合を読み込まない
6. `tests/api/mobile-api-v1-*.test.ts` が通る

## 未解決の質問
なし。
