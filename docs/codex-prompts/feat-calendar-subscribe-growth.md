# Codex 指示書: カレンダー購読の作り直しと入口の追加

仕様書: `specs/feat-calendar-subscribe-growth.md`（規則・文言・受け入れ条件は仕様書を正とする）。

`AGENTS.md` の規約に従う。**最新の `origin/main` からブランチを切る。** 仕様書と実際のコードが食い違っていたら、実装を進めずに報告する。既存テストの期待値だけが仕様書の変更と食い違うときは、止まらずに直し、PR に一覧を書く。

## 先に見るもの

- `app/api/calendar/[feed]/route.ts`、`lib/calendar/ical.ts`、`tests/app/calendar-ical-route.test.ts`
- `components/competition-calendar-links.tsx`（置き換える部品。計測が失敗しても操作を止めない書き方を引き継ぐ）
- `lib/db/queries/match-broadcasts.ts` の `getMatchBroadcastsForMatches`、`lib/competitions/retired.ts`

## やること

1. `lib/calendar/subscribe.ts`: リンクの作成と、リーグワン 12 チームの定数
2. `app/api/calendar/[feed]/route.ts`: `team-<slug>.ics`、取得範囲、視聴先、終了した試合
3. `lib/calendar/ical.ts`: 説明、計測用リンク、中止と延期、更新間隔
4. `components/calendar-subscribe.tsx` を作り、仕様書の 5 か所に置く。古い部品とテストは消す
5. `app/calendar/page.tsx`: 選択欄、`#subscribe` へのリンク、題名と説明
6. 受け入れ条件 1〜15 のテスト

## 間違えやすいところ

- `UID`・開始・終了を変えると、購読中の予定が二重になる
- 終了後の説明に点数や記事の題名を入れると、録画で見る人に結果が見えてしまう
- DB エラーのときに空のカレンダーを返すと、購読者の予定が全部消える
- iCal の文字列は既存の `escapeIcsText` を通す。URL の `&` はエスケープしない
- `/calendar` は週の表が主役。購読の枠を表より上に置かない

## 検証

- `pnpm tsc --noEmit`・`pnpm lint`・`pnpm test`・`pnpm build`。結果を完了報告に含める
- `team-japan.ics` の出力例（予定・終了・中止の 3 件、fixture でよい）を PR 本文に貼る
- 「壊して落ちる確認」2 つの出力と、仕様書の画面（幅 390 と 1280）を貼る
- 本番 DB への書き込み、LLM の呼び出し、Google への実際の登録はしない
- PR を出したら、Owner の確認とマージを待つ
