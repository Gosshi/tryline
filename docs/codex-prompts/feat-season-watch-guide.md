# Codex 指示書: 大会シーズンページを観戦ガイドにする

仕様書: `specs/feat-season-watch-guide.md`（受け入れ条件は仕様書を正とする）。

`AGENTS.md` の規約に従う。**最新の `origin/main` からブランチを切る。** 仕様書と実際のコードが食い違っていたら、実装を進めずに止めて報告する。

## 参考にする既存コード
- `app/c/[competition]/[season]/page.tsx` — 見出しの帯、`seasonFaqs`、`#guide` の枠、`formatMetadataDateRange`
- `lib/format/season-summary.ts` — `getSeasonBroadcastGuide`、`formatCompetitionBroadcastSentence`、`getCompetitionHubState`
- `components/match-header.tsx` — 視聴先リンクの見た目と `getBroadcastKindLabel`
- `components/match-card.tsx` の `MatchListRow` — 行の表示
- `tests/app/season-page-ia.test.tsx` — 並び順と FAQ のテスト

## 間違えやすい点
- 行全体が `<Link>`。中にリンクやボタンを入れない
- `SeasonMatchGroups` はクライアント部品。`Map` や放送データ全体ではなく、計算済みの文字列だけを渡す
- 放送データの無い試合も「空の組」として数える。数え忘れると、一部だけ放送がある大会で表示が消える
- 観る理由は勝敗とスコアに触れない（ネタバレ防止の対象のため）
- `page.tsx` はすでに 1,176 行ある。新しい処理は部品と `lib/format` に置き、ページには呼び出しだけを足す
- 観る理由の追加の読み込みは、ページ本体だけで行う。`generateMetadata` には足さない

## 守ること
- DB、マイグレーション、v1 API、`/calendar`、`/c/rwc/2027`、大会ガイド本文に触らない
- 料金や「無料」を書かない
- 依存パッケージを足さない

## 完了の定義
- 受け入れ条件 1〜14 を満たし、条件 12 の失敗出力と条件 13 のスクリーンショットを PR に載せる。画像を添付できないときは、保存先の絶対パスを報告する
- PR を作り、CI が緑であることを確認して、マージを待つ
