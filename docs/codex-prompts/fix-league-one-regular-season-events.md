# Codex 指示書: リーグワンの通常の節でも得点経過を自動で取り込む

仕様書: `specs/fix-league-one-regular-season-events.md`（受け入れ条件は仕様書を正とする）。

`AGENTS.md` の規約に従う。**最新の `origin/main` からブランチを切る。** 仕様書と実際のコードが食い違っていたら（関数名・型・処理が違う等）、実装を進めずにその場で止めて報告する。

**期限: 12/19（土）のリーグワン第2節までに本番へ出したい。PR は早めに出す。**

## やること
- `app/api/cron/fill-league-one-playoff-events/route.ts`
  - `fetchLeagueOnePlayoffMatchRefs` の呼び出しと import を消す
  - 対象の試合を DB から選ぶ。条件は「今の大会・終了済み・スコアあり・得点経過 0 件・公式 ID あり」（仕様書「変更後の処理」3）。条件は**すべてコード側でも**判定する
  - `kickoff_at` の新しい順に並べ、`MAX_MATCHES_PER_RUN = 6` 件だけ処理する
  - レスポンスに `candidates` を足す
  - 1 試合ごとの処理（取得 → 変換 → 0 件なら skip → `upsertMatchEvents` → `rejections`/`errors` → 1.5 秒待つ）は今のまま
- `tests/api/fill-league-one-playoff-events.test.ts` に受け入れ条件 1〜5 のテストを足す。既存 3 本はモックの組み方だけ直してよい（期待値は変えない）

## 守ること
- ルートの URL・ファイル名・ワークフロー（`.github/workflows/*.yml`）は変えない
- 本番 DB に書き込まない。本番に向けてルートを叩かない
- 公式ページの取得は既存の `fetchLeagueOneMatchDetail`（中で `fetchWithPolicy` を使う）だけを使う。取得の仕組みを新しく作らない
- `upsertMatchEvents` のスコア照合（`score_mismatch`）を弱めない・迂回しない
- `scripts/import-league-one-full.ts` は触らない

## 検証
- `pnpm tsc --noEmit`・`pnpm lint`・`pnpm test`・`pnpm build`。**すべて実行し、結果を完了報告に含める。**
- PR 本文に貼るもの:
  - 受け入れ条件 6 で落ちたテストの名前と出力（2 通りとも。変更は戻す）
  - `fetchWithPolicy` の同一ホストの待ち時間（`lib/scrapers/fetcher.ts` の `acquireSlot` / `minIntervalMs`）を含めて、6 試合が `maxDuration = 60` に収まるかの計算
- マージ前に `gh pr checks` が緑であること
- PR を出したら、マージを待つ
