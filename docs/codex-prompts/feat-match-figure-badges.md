# Codex 指示書: 得点図の国旗とクラブのバッジ

仕様書: `specs/feat-match-figure-badges.md`（規則・数値・受け入れ条件は仕様書を正とする）。土台は `specs/feat-match-scoring-figure.md`。

`AGENTS.md` の規約に従う。**最新の `origin/main` からブランチを切る。** 仕様書と実際のコードが食い違っていたら、実装を進めずに報告する。

## 先に見るもの

- `docs/notes/match-figure-badges-2027-01-01/`: 図の正解（SVG）、一覧（`badges.png`）、国旗の素材（`flags/`）
- `components/scoring-figure.tsx`、`components/team-badge.tsx`、`components/match-header.tsx` の `TeamBlock`

## やること

1. `lib/format/team-identity.ts`: `flags/` の 13 件を `TEAM_FLAGS` に足し、出典と著作権表示をコメントで書く
2. `lib/format/team-kit.ts`: `getTeamBadgeText`
3. 盾のバッジの部品を 1 つ作り、図とスコア帯の両方で使う
4. `components/scoring-figure.tsx`: 国旗かバッジをクロスバーの下に置く
5. `components/match-header.tsx`: クラブのときだけ新しいバッジにする
6. `design.md` に 1 段落
7. 受け入れ条件 1〜10 のテスト

## 間違えやすいところ

- 国旗を Web から取り直さない。素材はリポジトリにある
- `TeamBadge` の盾の色と文字を変えない。試合カードやカレンダーまで変わる
- バッジの色は `getTeamKitOrNull` ではなく、入れ替え後の `resolveMatchKits` の結果を使う
- 英語ページの `+n more` はクロスバーの下に出るので、国旗・バッジと重なる

## 検証

- `pnpm tsc --noEmit`・`pnpm lint`・`pnpm test`・`pnpm build`。結果を完了報告に含める
- 「壊して落ちる確認」2 つの出力と、「Owner が見て決めるもの」の画面を PR 本文に貼る
- 本番 DB への書き込みと LLM の呼び出しはしない
- PR を出したら、Owner の画面確認とマージを待つ
