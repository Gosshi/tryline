specs/feat-free-all-content.md を読んで実装してください。背景は docs/decisions.md の D039 です。

要点:
- lib/billing/paywall.ts に `export const PREMIUM_SALES_ENABLED = false;` を新設し、spec に列挙した各所をこのフラグで分岐させる。分岐を消さない。フラグ true のときは現行と同じ動作のままにする。
- 課金関連コード（Stripe/RevenueCat の webhook、ポータル、premium_until 判定、recap-locked ルート）は削除しない。
- DB・マイグレーションは変更しない。

エッジケース:
- サンプル試合（isSampleMatch）は現行でも全文公開。フラグ false でも挙動は同じ全文。
- レビューの見出しが2つ以下で `splitRecapForPaywall` が hasLocked=false を返す本文は、現行も全文。テストの本文は見出しを3つ以上にする。
- 英語ページ（app/matches/[id]/en/page.tsx）も同じ扱い。
- 料金リンクを消した後に、空の区切り線や余白が残らないこと。
- 既存テストで料金リンクを assert しているものは、更新したか・フラグ true をモックして残したかを PR 本文にファイルごとに書く。

完了の定義:
- spec の受け入れ条件1〜10をすべて満たす。
- `pnpm typecheck && pnpm lint && pnpm test` が通る。条件10（フラグ true で新規テストが落ちること）の結果を PR 本文に書く。
- PR を作成し、CI が緑であることを確認する。
