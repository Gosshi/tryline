# リーグワンの通常の節でも得点経過を自動で取り込む

## 背景

2026-12-12、リーグワン 2026-27 開幕節の土曜 4 試合が終わり、`Cron — Live Pipeline` を手動で実行してスコアは 4 試合とも入った。しかし得点経過（`match_events`）は 4 試合とも 0 件のままで、レビュー記事が 1 本も作られない。レビュー生成は得点経過がない試合を `events_unavailable` で見送るため、何度実行しても出ない。

原因: 定期処理でリーグワンの得点経過を取り込む処理は `app/api/cron/fill-league-one-playoff-events/route.ts` だけで、対象の試合一覧を **Wikipedia のプレーオフのページ**（`fetchLeagueOnePlayoffMatchRefs`）から取っている。通常の節の試合はこの一覧に載らないので、最初から処理されない。

```ts
// route.ts 現状（抜粋）
[refs, matches] = await Promise.all([
  fetchLeagueOnePlayoffMatchRefs(season),   // ← プレーオフの試合だけ
  loadMatches(competition.id),
]);
for (const ref of refs) {
  if (ref.homeScore === null || ref.awayScore === null) { skipped += 1; continue; }
  const match = matchesByLeagueOneId.get(ref.leagueOneMatchId);
  if (!match || match.status !== "finished" || match.match_events.length > 0) { skipped += 1; continue; }
  const detail = await fetchLeagueOneMatchDetail(ref.leagueOneMatchId);
  ...
```

昨季（2025-26）の通常の節 114 試合の得点経過は、シーズン後の 2026-05-31 に手動スクリプト `scripts/import-league-one-full.ts` でまとめて入れたもの（`match_events.created_at` の最小値が 2026-05-31 13:20 UTC）。つまり試合直後のレビューは昨季も自動では出ていない。D038 で Top 14 をやめてリーグワンに置き換えた今季、このままではシーズン中にリーグワンのレビューが 1 本も出ない。

材料はそろっている。
- 公式の試合 ID は DB にある。2026-27 の 106 試合すべてで `matches.external_ids.wikipedia_event_id` が `match_<数字>` 形式（2026-12-12 本番で確認）。`extractLeagueOneMatchId` がこれを数字に変換する
- 公式ページから得点経過を取る `fetchLeagueOneMatchDetail`（`lib/scrapers/league-one-match.ts:671`）と、DB へ書く `upsertMatchEvents`（`lib/ingestion/events.ts:179`、スコア不一致は `score_mismatch` で拒否）が既にある

## スコープ

対象:
- `fill-league-one-playoff-events` の処理対象を「Wikipedia のプレーオフ一覧に載った試合」から「DB 上で終了済み・スコアあり・得点経過 0 件・公式 ID あり の試合すべて」に変える
- 1 回の実行で処理する試合数の上限
- テスト

対象外:
- ルートの URL とファイル名の変更（`cron-live-pipeline.yml` と `cron-fill-league-one-playoff-events.yml` が URL を直接呼んでいる。名前は実態とずれるが、今回は変えない）
- `Cron — Live Pipeline` の起動頻度（GitHub の定期実行が 1 日 1 回程度しか動かない問題）は別件
- 昨季以前の大会の欠落（2024-25 に得点経過のない 6 試合がある）。`loadCompetition` は今の大会 1 つしか選ばないので、今回も触らない
- `scripts/import-league-one-full.ts` の変更

## データモデル変更

なし。

## API サーフェス

`POST /api/cron/fill-league-one-playoff-events`（URL・認証・リクエストボディは変えない）

### 変更後の処理

1. `loadCompetition(body.season)` は今のまま
2. `fetchLeagueOnePlayoffMatchRefs` は**呼ばない**（import も消す）。プレーオフの試合も DB の行に公式 ID が入っているので、下の 3 で同じように拾える
3. 対象の試合を DB から選ぶ。条件はすべて満たすもの:
   - `competition_id` が 1 の大会
   - `status = 'finished'`
   - `home_score` と `away_score` がどちらも null でない
   - 得点経過が 0 件（今の `match_events(id)` の埋め込みで判定してよい）
   - `extractLeagueOneMatchId(external_ids)` が null でない
4. `kickoff_at` の**新しい順**に並べ、先頭 `MAX_MATCHES_PER_RUN = 6` 件だけ処理する。残りは次回に回す
   - 理由: `maxDuration = 60`。1 試合で公式ページを最大 2 回取り、試合ごとに 1.5 秒待つ。6 件なら 60 秒に収まる見込み（DIVISION 1 は 1 節 6 試合）。`fetchWithPolicy` に同じホストへの待ち時間があるなら、それも足して 60 秒に収まるかを計算し、PR 本文に書く。新しい順にするのは、直前の節を先に埋めてレビューを早く出すため
5. 1 試合ごとの処理は今と同じ: `fetchLeagueOneMatchDetail` → `mapLeagueOneEvent` → 0 件なら skip（公式ページの更新待ち。次回また拾う）→ `upsertMatchEvents` → `rejected` があれば `rejections` に積む → 例外は `errors` に積んで次の試合へ → 各試合の後 `sleep(1_500)`
6. レスポンスに `candidates`（3 の条件に合った件数。4 で切る前）を足す。ほかのキー（`errors` `eventsInserted` `processed` `season` `skipped` `rejections`）と、`rejections` があれば 500 を返す動きは今のまま

### 型・関数

`loadMatches` の select に `home_score, away_score, kickoff_at` を足す。DB 側で絞れる条件（大会・終了済み・スコアが null でない）はクエリで絞り、`.order("kickoff_at", { ascending: false })` で並べる。そのうえで、3 の条件は**すべてコード側でも**確かめる（クエリの絞り込みは件数を減らすためで、正しさはコード側の判定で担保する）。上限 6 件で切るのは、コード側で絞った**後**。

## UI サーフェス

なし。

## LLM 連携

なし。この処理自体は LLM を呼ばない。同じワークフローの次の手順（Orchestrate）が、得点経過の入った試合のレビューを作る（既存の動き）。

## 受け入れ条件

テストは `tests/api/fill-league-one-playoff-events.test.ts` に足す。既存の 3 本は期待値を変えずに通すこと（3 本目は `fetchLeagueOnePlayoffMatchRefs` のモックに依存しているので、新しい処理に合わせてモックの組み方だけ直してよい。`rejections` があると 500 という期待値は変えない）。

1. **通常の節の試合を処理する**: DB に `wikipedia_event_id: "match_31135"`・`status: "finished"`・スコアあり・`match_events: []` の試合が 1 件ある。プレーオフ一覧は使わない。→ `fetchLeagueOneMatchDetail` が `31135` で 1 回呼ばれ、`upsertMatchEvents` がその試合の id で 1 回呼ばれる。`fetchLeagueOnePlayoffMatchRefs` は 1 回も呼ばれない
2. **対象外の試合を飛ばす**: 次の 4 件と、1 と同じ条件の 1 件が DB にある。→ `fetchLeagueOneMatchDetail` は 1 回だけ呼ばれる
   - 得点経過がもうある（`match_events: [{ id: "e1" }]`）
   - 公式 ID がない（`external_ids: {}`）
   - スコアが null
   - `status: "scheduled"`
3. **上限**: 条件に合う試合が 10 件ある。→ `fetchLeagueOneMatchDetail` は 6 回だけ呼ばれる。呼ばれたのは `kickoff_at` が新しい 6 件。レスポンスの `candidates` は 10
4. **公式ページに得点経過がまだない**: `fetchLeagueOneMatchDetail` が `events: []` を返す。→ `upsertMatchEvents` は呼ばれず、`skipped` が 1 増え、ステータスは 200
5. **1 試合の例外で止まらない**: 2 件のうち 1 件目で `fetchLeagueOneMatchDetail` が例外を投げる。→ 2 件目は処理され、`errors` に 1 件目の公式 ID を含む文字列が 1 件入る
6. **壊して落ちることの確認**: 次の 2 つをそれぞれ一時的に入れ、上のテストが落ちることを確かめてから戻す。落ちたテストの名前と出力を PR 本文に貼る
   - 上限の `6` を `10` に変える → 3 が落ちる
   - 得点経過がある試合を除く条件を消す → 2 が落ちる
7. `pnpm tsc --noEmit`・`pnpm lint`・`pnpm test`・`pnpm build` がすべて通る。マージ前に `gh pr checks` が緑

本番での確認（マージ・デプロイ後に Owner または Claude Code が行う。Codex は本番に書き込まない）:
- `Cron — Live Pipeline` を手動実行し、2026-12-12 の 4 試合（`84926168-60fa-4e6a-905e-ff21f3f5e7e3` `9ac20762-8c8b-4005-94e3-f18c44305e06` `724423b5-15ae-4a22-a8cf-16248855a508` `0992efe2-8167-4379-b21e-ee9ce5714548`）の `match_events` が 0 件でなくなること
- 同じ実行の Orchestrate で、4 試合の日本語レビューが `match_content` に作られること（公開か下書きかは問わない）

## 未解決の質問

なし（2026-12-12 Owner 承認）。
