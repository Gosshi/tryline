# 全コンテンツ無料化（Premium 販売停止）— iOS アプリ（tryline-mobile）

## 背景

D039（tryline の `docs/decisions.md`、2026-12-20）で Premium の新規販売を止め、全記事を無料にした。記事の壁は Web 側 spec（tryline の `specs/feat-free-all-content.md`）で v1 API が `locked: false` / `premium_required: false` を返すようになるため、**アプリのコードを変えなくても記事は全文読める**。

このアプリ側 spec は、残る購入導線と Premium の宣伝文言を消すためのもの。次のアプリ更新に含めればよく、Web 側より急がない。

## スコープ

対象:
- 設定画面の購入ブロック（`app/(tabs)/settings.tsx` L203〜 の `SubscriptionPurchaseBlock`）
- 試合ページの壁と購入ブロック（`src/matches/ContentSection.tsx` L111〜175 付近）
- ストーリーの壁表示（`src/stories/MatchStoriesSection.tsx` L331・L644〜647）

対象外:
- RevenueCat SDK・`src/purchases/` の削除（既存契約者の権利同期に使うため残す）
- 既存契約者の「Premium ご利用中」「有効期限」表示（L171・L197〜198。残す）
- 「購入を復元」など既存契約者向けの導線がある場合は残す

## 方針

`src/purchases/` に `PREMIUM_SALES_ENABLED = false` を置き、以下はこれを見て分岐する（Web と同じく、true に戻せば元の動作）。

- 設定画面: フラグ false なら `SubscriptionPurchaseBlock` とその見出し・説明文を描画しない
- `ContentSection`: フラグ false なら `showPurchase` を false にする。サーバーが `locked: true` を返した場合（古いサーバー・フラグ true に戻したとき）の壁は、購入ボタン無しの現行の分岐（「続きは Premium でお読みいただけます。」＋ログインボタン）になる。この分岐の文言は変えない
- ストーリー: `locked` を `PREMIUM_SALES_ENABLED && item?.premium_required && !me?.isPremium` にする

## データモデル変更 / API サーフェス

なし（v1 API は Web 側で変わる。型は変えない）。

## UI サーフェス

上記の3か所。購入ブロックを消した後に空の枠・余白が残らないこと。

## LLM 連携

なし。

## 受け入れ条件

1. フラグ false で、設定画面に購入ボタン（`SubscriptionPurchaseBlock`）が出ない。既存契約者の「ご利用中」表示は出る。
2. フラグ false で、`content.locked === true` を返すモックでも `ContentSection` に購入ボタンが出ない。
3. フラグ false で、`premium_required: true` のストーリー項目でも「続きは Premium でお読みいただけます。」が出ない。
4. 1〜3 をそれぞれテストにし、フラグ true をモックすると現行の表示に戻ることも確認する。
5. 既存のテスト・型チェック・lint が通る。
6. ネイティブ部品の追加は無いので EAS ビルドは不要だが、シミュレーターで設定画面と、レビューのある試合ページを開いて購入ボタンが無いことを確認し、スクリーンショットを PR に貼る。

## リリース時の Owner 作業（コード外）

- App Store Connect で、サブスクリプションを「販売停止」にする。RevenueCat の offering から商品が外れると、古いアプリでも `currentPackage` が null になり購入ボタンは出なくなる（`app/(tabs)/settings.tsx` L203 の条件）
- App Store の説明文・スクリーンショットに Premium の記載があれば更新する

## 未解決の質問

- App Store の販売停止を、このアプリ更新の公開前に行うか後に行うか（前に行っても古いアプリは購入ボタンが消えるだけで壊れない見込み。実機で確認する）
