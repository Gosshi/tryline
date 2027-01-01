# Codex 指示書: 端末通知が届かない 3 つの原因を直す

仕様書: `specs/fix-push-notification-delivery.md`（受け入れ条件は仕様書を正とする）。

`AGENTS.md` の規約に従う。**最新の `origin/main` からブランチを切る。** 仕様書と実際のコードが食い違っていたら、実装を進めずに止めて報告する。

## やること
- `lib/push/notifications.ts`: お気に入りの照合で `slug` と小文字の `shortCode` の両方を見る。記事通知の select・型・`mapContentRow` に `short_code` を通す
- `send-prematch-notifications/route.ts`: `kickoffTimeTbd` の試合を除く
- `vercel.json`: 定期実行を 3 本足す
- `.github/workflows/cron-send-*.yml` 2 本: `schedule` を消し、`workflow_dispatch` を残す
- `lib/llm/notify.ts`: `notifyPushDeliveryFailed` を足し、両 route の失敗時に呼ぶ
- 受け入れ条件 1〜8 のテスト

## 入出力の例
- 端末 `team_slugs: ["jpn"]`、試合 日本（slug `japan`、略号 `JPN`）対 フランス → 送る
- 端末 `team_slugs: ["nzl"]`、同じ試合 → 送らない
- URC の試合 `kickoff_time_tbd: true`、仮の時刻が 60 分後 → 送らない。送信記録も作らない

## 守ること
- 3 つの修正を 1 本の PR にまとめる。**時刻未定の除外を入れずに照合だけを直すと、誤った通知が実際に届く**
- アプリ、`/api/v1/push/register`、DB、マイグレーションに触らない。本番の通知 API を呼ばない
- お気に入り無しの端末の扱い、1 回 3 件の上限、プレビュー 22:30 の枠、通知文を変えない
- Discord の連絡やログに端末のトークンを出さない

## 完了の定義
- 受け入れ条件 1〜10 を満たし、条件 9 の (a)〜(c) の失敗出力を PR 本文に貼る
- `pnpm tsc --noEmit`・`pnpm lint`・`pnpm test`・`pnpm build` の結果を PR 本文に書く
- PR を作り、CI が緑であることを確認して、マージを待つ
