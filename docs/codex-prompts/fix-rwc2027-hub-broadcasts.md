# Codex 指示書: RWC 2027 ページの視聴方法を、登録済みの放送情報から出す

仕様書: `specs/fix-rwc2027-hub-broadcasts.md`（受け入れ条件は仕様書を正とする）。

`AGENTS.md` の規約に従う。**最新の `origin/main` からブランチを切る。** 仕様書と実際のコードが食い違っていたら、実装を進めずに止めて報告する。

## やること
- `app/c/rwc/2027/page.tsx`: 直書きの「未発表」2 か所を、`getMatchBroadcastsForMatches` → `getSeasonBroadcastGuide` の結果に置き換える。参考は `app/c/[competition]/[season]/page.tsx` の同じ処理
- 同ファイルの `generateMetadata`: `formatCompetitionBroadcastSentence` の文を `description` の末尾に足す
- `tests/app/rwc2027-hub-page.test.tsx` と `tests/app/competition-search-snippets.test.ts` に受け入れ条件 1〜3・5 のテスト

## 入出力の例
- 入力: DAZN（streaming, order 0）、J SPORTS（録画放送）（tv, order 10）、どちらも `scope: "competition"`、`verifiedAt: "2027-01-01T03:00:00Z"`
- 出力: `このシーズンはDAZN・J SPORTS（録画放送）で全試合を視聴できます（1月1日確認）。試合ごとのチャンネルや配信ページは各サービスの番組表でご確認ください。`

## エッジケース
- 放送の行が 0 件 → 既存の「確認中」の文。サービスのリンクは出さない
- 試合が 0 件 → 今の `PendingState` のまま。放送のクエリを呼ばない
- メタデータで放送のクエリだけが失敗 → 日本代表戦の文は残す

## 守ること
- `lib/` と `components/` は変えない。文言を独自に組み立てない
- 地上波・料金・「独占」には触れない
- 本番 DB に触らない。仕様書の SQL は Owner が実行する

## 完了の定義
- 受け入れ条件 1〜8 をすべて満たし、条件 7 の失敗出力を PR 本文に貼る
- `pnpm tsc --noEmit`・`pnpm lint`・`pnpm test`・`pnpm build` の結果を PR 本文に書く
- PR を作り、CI が緑であることを確認して、マージを待つ
