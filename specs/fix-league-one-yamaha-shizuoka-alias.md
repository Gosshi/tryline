# リーグワン公式の静岡の新しい英語名を対応表に足す

## 背景

2026-12-13 の開幕節から、league-one.jp の日程ページで静岡の英語名が `YAMAHA SHIZUOKA BlueRevs` になった。Tryline の対応表 `TEAM_SLUG_BY_LEAGUE_ONE_NAME`（`lib/scrapers/league-one-schedule.ts`）には `Shizuoka Blue Revs` / `Shizuoka BlueRevs` しかなく、取り込み時に次の警告を出して静岡の試合を丸ごと読み飛ばしていた。

```
[league-one-live] unresolved team names { names: [ 'YAMAHA SHIZUOKA BlueRevs' ], season: '2026-27' }
```

結果、クボタ×静岡（`ce124d25-4e24-4434-a6cd-a90ab43fc970`、12/13）は `scheduled` のまま `updated_at` が 11/18 から動かず、スコアも得点経過もレビューも入らない。今季の静岡の試合すべてに同じことが起きる（次は 12/20 静岡×相模原）。

## スコープ

対象: 対応表に `"Yamaha Shizuoka BlueRevs": "shizuoka-blue-revs"` を 1 行足す（照合は大文字小文字を区別しないので 1 行で足りる）。テスト 1 本。
対象外: 名前が変わったときに気づく仕組み（警告は出ているが誰も見ていない）。別件。

## データモデル変更 / API / UI / LLM

なし。

## 受け入れ条件

1. `tests/ingestion/league-one-2026-27.test.ts` に、実フィクスチャの静岡の試合カードの名前を `YAMAHA SHIZUOKA BlueRevs` に置き換えても `shizuoka-blue-revs` に解決され、`console.error` が呼ばれないテストがある
2. 対応表の追加行を消すと 1 のテストが落ちる（確認済み: `× resolves the YAMAHA-prefixed Shizuoka name to the existing slug`）
3. 既存テスト・`pnpm tsc --noEmit`・lint が通る
4. 本番確認: マージ・デプロイ後に `Cron — Live Pipeline` を手動実行し、`ce124d25-…` が `finished` になりスコアと得点経過が入る

## 実装

Owner の明示指示（2026-12-14）により、例外として Claude Code が実装・マージまで行う。Codex 指示書は作らない。
