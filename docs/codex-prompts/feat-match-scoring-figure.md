# Codex 指示書: 試合ページの得点図と、チーム配色

仕様書: `specs/feat-match-scoring-figure.md`（規則・数値・受け入れ条件は仕様書を正とする）。

`AGENTS.md` の規約に従う。**最新の `origin/main` からブランチを切る。** 仕様書と実際のコードが食い違っていたら、実装を進めずに報告する。

## 先に見るもの

- `docs/notes/match-scoring-figure-2027-01-01/*.svg`: 図の正解。ブラウザで開いて比べる
- 同じフォルダの PNG: 配色の見本と、ページの雰囲気。本文・リード文・内訳の表は実装しない
- `components/match-spoiler-boundary.tsx`、`components/spoiler-score.tsx`、`app/globals.css` の `Spoiler guard` の節: スコアを隠す仕組み
- `components/match-events-section.tsx`: 得点の照合（`eventIntegrity`）の使い方

## やること

1. `lib/format/team-kit.ts`: 仕様書の配色の表と `resolveMatchKits`
2. `lib/format/scoring-figure.ts`: `buildScoringFigure`。照合は既存の `computeEventPointTotals` と `eventTotalsMatchFinalScore` を使う
3. `components/scoring-figure.tsx`: 図、縦書きの見出し、読み方の行
4. `components/match-header.tsx`・`components/match-detail-user-state.tsx`・`app/matches/[id]/page.tsx`・`app/matches/[id]/en/page.tsx`: `scoring` を渡して組み込む
5. `app/globals.css`: `data-spoiler-fallback` の切り替え
6. `components/score-graph.tsx`・`components/match-events-section.tsx`: 階段状の線、新しい配色、破線
7. `design.md`: 得点図と配色の節（使う場所は試合ページだけ、と書く）
8. 受け入れ条件 1〜16 のテスト

## 間違えやすいところ

- `getTeamColor` の値を変えると、API・アプリ・OG 画像の色まで変わる。**変えない**
- 図を `SpoilerScore` で包まない。`data-spoiler-content` で隠し、隠している間だけ今のスコア帯を出す
- `MatchHeader` はクライアント側の部品からも呼ばれる。得点の照合はページ（サーバー側）で行い、結果だけを渡す
- コンバージョンの行は、どのトライのものかを持っていない。仕様書の対応の規則どおりに付ける
- wide と narrow の SVG は両方 HTML に入る。テストで球を数えるときは片方に絞る

## 検証

- `pnpm tsc --noEmit`・`pnpm lint`・`pnpm test`・`pnpm build`。結果を完了報告に含める
- 「壊して落ちる確認」3 つの出力を PR 本文に貼る
- 「Owner が見て決めるもの」の画面を PR に貼る
- 本番 DB への書き込みと LLM の呼び出しはしない
- PR を出したら、Owner の画面確認とマージを待つ
