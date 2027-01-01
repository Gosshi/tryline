# 記事生成の無駄を止め、前日 22 時台に必ず生成を起動する

決定: `docs/decisions.md` D041（2027-01-01、Owner 承認済み）。根拠: `docs/research/2027-01-ops-audit-result.md`（以下「調査結果」）

## 背景

- 月曜のレビュー作り直し、公開されない英語レビュー、結果を使わない検索で、月 約$18 のうち約$5 を無駄にしている
- 手動の事実が無い試合は前日 22:00 までプレビューを保留する。その後の起動を GitHub Actions に頼っていて、直近 6 週では日曜 01:40 の試合に間に合う回が 0 だった。シックス・ネーションズ（2/6 開幕）15 試合中 10 試合が該当する

**期限: 変更 4 は 2/5（金）22:05 JST より前に本番で動いていること。**

## スコープ

対象:
1. レビューの定期的な作り直しを止める
2. リーグワンの英語記事（プレビューとレビュー）の自動生成を止める
3. Discord への記事通知を消す
4. 22:05 と 22:20 に Vercel からプレビュー生成を起動し、同じ試合の二重生成を防ぐ
5. 使わない検索を止める

対象外:
- 品質チェックの誤判定、リーグワン公式ページの取り込み、OpenAI 残高切れの警告（別の仕様にする）
- `cron-preview-lineup-catchup`、`cron-live-pipeline` の時刻
- 公開済みの英語ページ、英語を作る手動の手段（`/api/cron/generate-content` の `language: "en"`、`scripts/`）
- 過去記事の作り直し

## データモデル変更

なし。マイグレーションもしない。`match_content.discord_notified_at` の列は残す。

## 変更

### 1. レビューの定期的な作り直し

`.github/workflows/cron-post-match-recap-refresh.yml`

- `schedule` を消し、`workflow_dispatch` だけにする。`from` / `to` を指定する手動の起動は今のまま動く
- 月曜・火曜の分岐（`EVENT_SCHEDULE`、`weekly-monday`、`tuesday-recent-manual-facts`）も消す
- 火曜の回だけが使う `app/api/cron/matches-with-recent-manual-facts/route.ts` と `tests/api/matches-with-recent-manual-facts.test.ts` を**削除する**。貼り付けた時点で作り直すため役割が無く、6 回連続で対象 0 件だった

### 2. 英語記事の自動生成

次の 3 か所の英語の呼び出しを消す。

| 場所 | 今 |
|---|---|
| `lib/cron/orchestrate.ts` | `generateLeagueOneEnglishContent`（プレビューとレビューの 2 回） |
| `app/api/ops/facts/regenerate/route.ts` | `action === "generate"` のときの `"en"` |
| `app/api/discord/interactions/route.ts` | 同上 |

- 呼び出しが無くなって使われなくなった関数・import・返り値の項目も消す
- `generateMatchContent` の英語対応と、英語ページ `/matches/[id]/en` は変えない

### 3. Discord への記事通知

- `.github/workflows/cron-post-to-x.yml`、`app/api/cron/notify-discord/route.ts`、`tests/api/notify-discord.test.ts` を削除する
- `lib/env.ts` から `DISCORD_WEBHOOK_JA`・`DISCORD_WEBHOOK_EN` を消す。`tests/env.test.ts` も合わせる。Vercel に値が残っていても起動に失敗しないこと
- この通知だけが使っていた関数は、他に参照が無いことを全体検索で確かめてから消す。`lib/x/` は `x-post-reminders` も使っている
- **消さないもの**: `app/api/cron/x-post-reminders`、`lib/llm/notify.ts`（運用の警告）、`app/api/discord/interactions`（事実の貼り付け）

### 4. 22 時台の起動と二重生成の防止

**起動**
- `vercel.json` の `crons` に `{ "path": "/api/cron/orchestrate", "schedule": "5,20 13 * * *" }` を足す（UTC。JST 22:05 と 22:20）
- `app/api/cron/orchestrate/route.ts` に `GET` を足す。認証は `POST` と同じ `assertCronAuthorized`
- `GET` は**プレビューだけ**を処理する。`runOrchestrate` に処理する種類を渡せるようにし、省略時（`POST`）は今までどおり両方。プレビューだけのときは、レビュー候補の DB 照会もしない
- `GET` では `notifyRecapSkipped` を渡さない（毎晩 2 回の警告を増やさないため）。時間切れで残った件数は `console.info` に出す
- `GET` で全体が失敗したら 500 を返す（`POST` の 200 は変えない）

1 回に始められるのは開始から 65 秒以内の分で、少なくとも 3 試合。候補はキックオフの早い順なので、未明の試合（3 月末まで 1 晩に最大 2 試合）が先に処理される。

**二重生成の防止**

今は、同じ試合を 2 つの処理が同時に作ることを防ぐ仕組みが無い。起こりうる重なりは 2 つ。

- (a) 22 時台の回と、遅れて動いた `live-pipeline`（実測で 20:39〜23:42 に動く）
- (b) 22 時台の回と、22:00 前後の貼り付け。`/ops/facts` は全試合を保存したあと、3 試合ずつ順に作る。後ろの試合は「手動の事実があり、記事が無い」状態で待っている

(b) は**待つ**ことで防ぐ: `runOrchestrate` のプレビュー候補のうち、手動のプレビュー事実の最新の `fetched_at` が現在から **15 分未満**の試合は、その回では作らない（`held` に数える）。画面が閉じられて生成されなかった試合は、次の回が拾う。`POST` にも同じ規則を使う。

(a) は**予約**で防ぐ: 新しいファイル（例 `lib/cron/generation-claim.ts`）に、`pipeline_runs` を使った予約を作る。

1. メンバー表の取り込みと検索より前に、予約の行を入れる: `stage: 6`、`status: "retry"`、`cost_usd: 0`、`duration_ms: 0`、`output: { "claim": true }`、`match_id`、`content_type`
2. 同じ `match_id`・`content_type`・`stage = 6` で `created_at` が 10 分以内の行を、`created_at`、`id` の順に読む。**先頭が自分でなければ**、自分の行を消してその試合を飛ばす（`skipped` に数える）
3. 先頭が自分なら、`match_content` に同じ種類の日本語の `draft` / `published` がもう無いかを読み直す。あれば予約を消して飛ばす
4. 生成が終わったら、成功・失敗・スキップのどれでも `finally` で自分の予約の行を消す

- 処理が途中で打ち切られて予約が残っても、10 分で無効になる。22:05 の回は 22:10 までに終わるので、22:20 の回は止まらない
- 予約の書き込み・読み取りに失敗したら、エラーを記録して**生成は続ける**。記事が出ないことのほうが、二重生成（1 試合 約$0.1）より悪い
- `runOrchestrate` のプレビューとレビューの両方で使う
- `/ops/facts` と Discord の貼り付けは、予約を**確認しない**（新しい事実を必ず反映するため）。ただし生成中は予約の行を入れ、終わったら消す

### 5. 使わない検索

`lib/llm/sourced-facts/fetch.ts`

- `isSourcedFactsEnabledForMatch` が `publishesMatchArticles(match.competition?.family)`（`lib/competitions/article-policy.ts`）を返すようにする。撤退した大会と日程だけの大会は、既存の `not_enabled_for_match` で、検索も JRFU の取得もせずに返る
- **レビュー**で、自動の事実に使える枠が 0（`cachedSelection.manualTotal >= MAX_STORED_FACTS`、つまり手動が 8 件以上）なら検索しない。`force: true` でも同じ。返り値は `cached: true`、`fetched: false`、`skippedReason: null`、`facts: cachedSelection.selected`
- このとき `pipeline_runs` に検索の記録を**残さない**。成功の記録を残すと、あとで手動の事実が減っても「検索済み」と扱われて、二度と検索しなくなる。`console.info` に出すだけにする
- プレビューの既存の分岐（手動が 1 件でもあれば検索しない）は変えない

## LLM 連携

新しい呼び出し、プロンプト、モデルの変更は無い。呼び出しは減るだけ。

## 受け入れ条件

1. `cron-post-match-recap-refresh.yml` に `schedule` が無く、`workflow_dispatch` がある。火曜用の API とテストが無い
2. リーグワンのプレビューとレビューを `runOrchestrate` で処理したとき、`generateContent` の第 3 引数に `"en"` が 1 回も渡らない。`/ops/facts` と Discord の貼り付けで初めて生成する場合も同じ。日本語は今までどおり作られる
3. リポジトリのコードとテスト（`specs/`・`docs/` を除く）に `notify-discord` の参照が無い。`x-post-reminders` と `lib/llm/notify.ts` のテストは変更なしで通る
4. `vercel.json` に 13:05・13:20 UTC の `/api/cron/orchestrate` があり、既存の 4 本が残っている（`tests/workflows/push-notification-schedules.test.ts` に足す）
5. `GET` は、認証なしで 401。認証ありで保留の明けたプレビューを作り、対象のレビューがあっても作らない。全体の失敗で 500。`POST` はプレビューとレビューの両方を処理し、失敗時の応答も変わらない
6. 22:05 JST の時点で、手動の事実が無い翌日 01:40 の試合が作られる。21:59 の時点では作られない
7. 手動の事実が 14 分前に入った試合は作られず、15 分前なら作られる。複数の事実があるときは最新の時刻で判定する
8. 同じ試合に先の予約（9 分前）があれば、メンバー表の取り込み・検索・生成のどれも呼ばれず、先の予約の行は残る。11 分前の予約なら作られる
9. 候補を読んだあとに別の処理が記事を保存した場合、その試合は作られない
10. 生成が例外を投げても予約の行が消える。予約の書き込みが失敗しても生成は行われる
11. `/ops/facts` の作り直しは、他の予約があっても実行され、終わると自分の予約だけを消す
12. 手動の事実が 8 件あるレビューでは、`force: true` でも検索が呼ばれず、`pipeline_runs` に書き込まない。7 件なら検索する。手動 1 件のプレビューは今までどおり検索しない
13. プレミアシップとスーパーラグビーでは検索されない。リーグワン、シックス・ネーションズ、大会の family が `null` の試合では検索される
14. 壊して落ちる確認: 予約の確認を外すと条件 8、15 分の待ちを外すと条件 7、枠の判定を外すと条件 12 のテストが落ちる。失敗の出力を PR に載せる
15. 型チェック、変更ファイルの lint、全テスト、ビルドが通り、CI が緑

既存テストのうち、英語の呼び出しを期待するもの（`tests/cron/orchestrate.test.ts`、`tests/api/ops-facts.test.ts`、`tests/api/discord-interactions.test.ts`）と、撤退した大会で検索が有効だと期待するもの（`tests/llm/sourced-facts.test.ts` の `isSourcedFactsEnabledForMatch`）は、この仕様に合わせて期待値を変える。

## マージ後

- Owner: Vercel から `DISCORD_WEBHOOK_JA`・`DISCORD_WEBHOOK_EN` を削除する（他の Discord の変数は消さない）
- Claude Code: デプロイの翌日以降に、Vercel の実行記録で 22:05 と 22:20 の `GET` が 200 を返していることを見る。最初の実地確認は 1/8（金）の夜。1/9（土）のリーグワンで、手動の事実が無い試合のプレビューが 22:30 までにできていること、同じ試合の生成が 1 回だけであることを `pipeline_runs` で確かめる

## 残る制限

- 貼り付けの前から始まっていた生成が、貼り付け後の生成より遅く終わると、古い版で上書きされうる。今もある問題で、22:00 までに貼れば起きにくい
- 貼り付けなかった試合のレビューには、後から出たコメントが入らない

## 未解決の質問

なし。
