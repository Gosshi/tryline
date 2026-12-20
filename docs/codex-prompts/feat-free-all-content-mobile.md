docs/specs/feat-free-all-content-mobile.md を読んで実装してください。

要点:
- src/purchases/ に `export const PREMIUM_SALES_ENABLED = false;` を置き、設定画面の購入ブロック、ContentSection の購入ブロック、ストーリーの Premium 壁をこのフラグで分岐させる。true に戻せば現行の動作になるようにし、分岐は消さない。
- RevenueCat SDK と src/purchases/ の既存処理は削除しない。既存契約者の「ご利用中」「有効期限」表示は残す。

エッジケース:
- サーバーが古い挙動で `locked: true` / `premium_required: true` を返しても、購入ボタンや「続きは Premium で」が出ないこと。
- 購入ブロックを消した後に空の枠や余白が残らないこと。

完了の定義:
- spec の受け入れ条件1〜6を満たす。フラグ true をモックしたテストで現行表示に戻ることも確認する。
- 既存のテスト・型チェック・lint が通る。
- シミュレーターで設定画面とレビューのある試合ページのスクリーンショットを PR に貼る。
- PR を作成する。
