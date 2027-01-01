# Codex 指示書: 記事生成の無駄を止め、前日 22 時台に必ず生成を起動する

仕様書: `specs/fix-content-generation-waste.md`（受け入れ条件は仕様書を正とする）。

`AGENTS.md` の規約に従う。**最新の `origin/main` からブランチを切る。** 仕様書と実際のコードが食い違っていたら、実装を進めずに止めて報告する。

**期限: 2/5（金）22:05 JST より前に本番で動いていること。** できれば 1/8（金）の夜までにマージし、リーグワンで先に確かめたい。

## 参考にする既存コード

- `lib/cron/orchestrate.ts` — 候補の選び方、保留（`isPreviewHeldForResearch`）、`processWithConcurrency`、依存の渡し方
- `app/api/cron/weekly-digest/route.ts` — Vercel cron から呼ばれる `GET` の形
- `lib/llm/sourced-facts/fetch.ts` — `selectSourcedFactsForGeneration`、プレビューの `manual_facts_present` の分岐
- `tests/cron/orchestrate.test.ts` — 保留のテスト、DB のモック
- `tests/workflows/push-notification-schedules.test.ts` — `vercel.json` の検査

## 間違えやすい点

- Vercel cron は `GET` で呼ぶ。`POST` だけだと 405 になる
- `vercel.json` の時刻は UTC。22:05 JST は 13:05
- 予約は、メンバー表の取り込みと検索**より前**に取る。生成の直前では検索の費用を二重に払う
- 予約を消すときは自分の `id` だけを指定する。試合 ID で消すと、ほかの処理の予約まで消える
- 予約の読み書きが失敗しても生成は止めない
- 手動の事実の件数は `isManualSourcedFact` で数える既存の関数を使う。プレビューの分岐は `model_version` を見ていて、判定が違う
- レビューで検索を省いたときに、`pipeline_runs` へ成功の記録を残さない
- `lib/x/` の関数は `x-post-reminders` も使う。消す前に参照を全体検索する
- `cron-post-to-x.yml` は名前と違い、中身は Discord への記事通知。X への投稿処理ではない
- プレビューとレビューの英語の呼び出しは別々に 2 か所ある

## 守ること

- DB の変更、マイグレーション、LLM のプロンプトとモデルの変更をしない
- 実際の LLM を呼ぶスクリプトや、本番の workflow を動かさない
- `x-post-reminders`、`lib/llm/notify.ts`、`app/api/discord/interactions` の事実の貼り付けを消さない
- `.env*` を読まない。依存パッケージを足さない

## 完了の定義

- 受け入れ条件 1〜15 を満たし、条件 14 の失敗の出力を PR に載せる
- PR に、変更 1〜5 ごとの変更ファイルの一覧と、消したファイルの一覧を載せる
- PR を作り、CI が緑であることを確認して、マージを待つ
