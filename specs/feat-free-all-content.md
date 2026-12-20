# 全コンテンツ無料化（Premium 販売停止）— Web

## 背景

D039（`docs/decisions.md`、2026-12-20）で、Premium（月額980円）の新規販売を止め、壁の向こうの記事を全員に公開すると決めた。実測では、6週間で壁を見た人79人、料金ページのクリック3人、実課金0人。流入を集めているのは無料のページ（日程・対戦成績・放送予定）で、壁はレビューを読み切る妨げにしかなっていない。

アプリ（tryline-mobile）は v1 API の `locked` / `premium_required` で壁を出しているので、**サーバー側を直せば公開済みの古いアプリでも全文が読める**。アプリ側の購入画面の整理は別 spec（`specs/feat-free-all-content-mobile.md`）。

## スコープ

対象:
- レビュー全文の公開（Web の日本語・英語の試合ページ、v1 本文 API、v1 ストーリー API）
- 新規購入の停止（Stripe Checkout、料金ページ）
- 料金ページへの誘導リンクと Premium の宣伝表示の非表示
- チャットの「続きは Premium で」表示の差し替え

対象外:
- 課金関連コードの削除（D039 決定2。webhook・ポータル・`premium_until` の判定・RevenueCat 同期は残す）
- チャットの回数制限そのものの変更（未決事項。下記）
- 既存の記事・DB の変更、マイグレーション
- 特商法表記・プライバシーポリシー・利用規約の文面（Owner が別途判断）

## 方針: 1か所のフラグで切り替える

`lib/billing/paywall.ts` を新設し、次を export する。

```ts
/** D039: Premium の販売と記事の壁を止めている間は false。 */
export const PREMIUM_SALES_ENABLED = false;
```

以下の各所はこのフラグを見て分岐する。**分岐を消してフラグ無しで書き換えない**（D039 の再検討条件を満たしたとき、true に戻すだけで元の動作に戻せるようにする）。フラグが true のときの動作は現行と完全に同じであること。

## データモデル変更

なし。

## API サーフェス

### `app/api/v1/matches/[id]/content/route.ts`

現行（L54〜67）:

```ts
const canReadFullRecap = premium || sampleMatch;
const locked = Boolean(!canReadFullRecap && recapSplit?.hasLocked && recapSplit.lockedMd);
const recapMarkdown = content.recap && recapSplit && !canReadFullRecap ? recapSplit.freeMd : content.recap?.contentMdJa;
```

変更後は `canReadFullRecap = !PREMIUM_SALES_ENABLED || premium || sampleMatch`。結果として、未ログイン・無料ユーザーでも `locked: false`、`recap.content_md` は全文（`content.recap.contentMdJa` と一致）。`isPremium` フィールドは型互換のため残し、値は現行どおり（実際の契約状態）。

### `app/api/v1/stories/route.ts`

L285〜297 の `premiumRequired` を `PREMIUM_SALES_ENABLED && !sampleMatch && recapSplit.hasLocked && Boolean(recapSplit.lockedMd)` にする。`buildContentItem` に渡す要約元（`recapSplit.freeMd`）は変えない（`summarizeMarkdown` は最初の段落しか使わないので、全文を渡しても結果は同じ）。

### `app/api/stripe/checkout/route.ts`

フラグが false なら、認証や Stripe 呼び出しより前に `410` と `{ "error": "sales_closed" }` を返す。Stripe API は呼ばない。

### 変更しないもの

`app/api/stripe/webhook`、`app/api/stripe/portal`、`app/api/revenuecat/webhook`、`app/api/v1/me/entitlement/sync`、`app/api/me/premium`、`app/api/matches/[id]/recap-locked`（ページ側が呼ばなくなるだけで、ルートは残す）。

## UI サーフェス

### 試合ページ（`app/matches/[id]/page.tsx` L281〜290、`app/matches/[id]/en/page.tsx` L137 付近）

フラグが false なら `recapSplit` を作らない（`null` 扱い）。結果として `freeRecapContent` は全文、`hasLockedContent` は false、`nextLockedHeading` は null になり、`PremiumRecapSection` は壁を出さず `/api/matches/[id]/recap-locked` も呼ばない。`SampleRecapCta`（L542、en L228）はフラグが false なら描画しない。

### 料金ページへの誘導（フラグが false なら描画しない）

| ファイル | 対象 |
|---|---|
| `components/header-user-controls.tsx` L51〜57 | `cta_id: site_header_pricing` のリンク |
| `components/mobile-header-menu.tsx` L210〜216 | `mobile_header_pricing` |
| `components/user-menu.tsx` L99〜103 | `destination: pricing` のリンク（同ファイルのポータルリンクは残す） |
| `components/home-user-state.tsx` L124〜130 | `home_hero_pricing` |
| `app/page.tsx` L716〜722 | `home_recent_reviews_pricing` |
| `components/match-content.tsx` L417〜429 | `match_content_locked_pricing`（壁が出ないので通常は到達しないが、フラグで明示的に止める） |
| `components/site-footer.tsx` L19 | 「料金プラン」 |
| `app/c/[competition]/[season]/page.tsx` L1079 | `<PremiumUpsellBanner />` |

リンクを消したことで周囲の余白や区切り線が不自然に残る場合は、その要素ごと出さない。

### 料金ページ（`app/pricing/page.tsx`）

URL は残す（外部・検索からの到達と既存契約者のため）。フラグが false のときの表示:

- 見出し「Premium の新規受付を終了しました」
- 本文「Tryline の記事はすべて無料でお読みいただけます。」と、トップへのリンク
- 既存契約者の解約導線は、現行どおり `components/user-menu.tsx` のポータルリンク（`/api/stripe/portal`）を残す。料金ページには新たに足さない
- `PricingForm`・`PricingAuthResume` は描画しない
- metadata を `robots: { index: false }` にする

`app/sitemap.ts` L130 の `/pricing` はフラグが false なら出さない。

### チャット（`components/match-chat.tsx` L328〜340）

1問使い切った後の「1問使用済み。続きは Premium で」と `<Paywall contentType="chat" …>` を、フラグが false なら次に差し替える:

- 文言「この試合で質問できるのは1問までです。」
- `<MatchChatPanel disabled matchId={matchId} />` をそのまま表示（`Paywall` で包まない）

回数制限（未契約は1試合1問、契約者は1日30問）は変えない。

## LLM 連携

なし。チャットの呼び出し回数は変わらない。

## 受け入れ条件

1. `lib/billing/paywall.ts` に `PREMIUM_SALES_ENABLED = false` があり、上記の各所がこれを import している。
2. **v1 本文 API**: `tests/api/mobile-api-v1-content.test.ts` に、未ログインで3つ以上の見出しを持つレビュー（`splitRecapForPaywall` が `hasLocked: true` を返す本文）を返すケースを追加し、`locked === false` かつ `recap.content_md === contentMdJa`（全文と完全一致）を確認する。同じテストをフラグ true に差し替えて実行すると、現行どおり `locked === true` と `freeMd` が返ることも確認する（フラグの差し替えは `vi.mock("@/lib/billing/paywall", …)` で行う）。
3. **v1 ストーリー API**: `tests/api/mobile-api-v1-stories.test.ts` で、3つ以上の見出しを持つレビュー項目が、未ログインで `premium_required === false` になること。フラグ true では現行どおり。
4. **試合ページ**: 日本語・英語とも、未ログインで描画した HTML に、本文の3つ目の見出し（`splitRecapForPaywall` の `lockedStart`）より後にある段落の文字列が含まれる（現行では含まれない＝壁の向こう。見出し自体は `nextLockedHeading` として壁の上に出るので判定に使わない）。`SampleRecapCta` が描画されない。
5. **Checkout**: `tests/app/stripe-checkout-route.test.ts` で、フラグ false のとき `410` と `{ error: "sales_closed" }` を返し、Stripe のモックが一度も呼ばれない。フラグ true では既存テストがそのまま通る。
6. **料金ページ**: `tests/app/pricing-page.test.tsx` で、フラグ false のとき「新規受付を終了しました」が出て、`PricingForm` が描画されず、metadata の robots が noindex。sitemap に `/pricing` が含まれない（`tests/app/sitemap-lastmod.test.ts` 等、既存の sitemap テストを更新）。
7. **誘導リンク**: 上表の各リンクとバナーが、フラグ false で描画されない。既存テスト（`tests/app/home-page.test.tsx`、`tests/app/season-page-ia.test.tsx`、`tests/components/premium-upsell-banner.test.tsx`、`tests/components/sample-recap-cta.test.tsx`、`tests/components/match-content.test.tsx`、`tests/app/support-page.test.tsx` ほか、`grep -rlE "/pricing|PremiumUpsellBanner|SampleRecapCta|premium_required" tests` で出るもの）のうち、料金リンクの存在を assert しているものは、フラグ false の期待値に更新するか、フラグ true をモックして現行の期待値を保つ。**どちらにしたかを PR 本文にファイルごとに書く。**
8. **チャット**: 1問使用後に「この試合で質問できるのは1問までです。」が出て、`Paywall` が描画されない。`tests/api/chat-rate-limit.test.ts` は変更不要で通る。
9. `pnpm typecheck`・`pnpm lint`・`pnpm test` が通る。CI が緑であることを PR 上で確認する。
10. 壊して確かめる: フラグを一時的に true にしてテストを流し、条件2〜8の「フラグ false」側のテストが落ちることを確認する（PR 本文に結果を書く。コミットはフラグ false で行う）。

## リリース後の Owner 作業（コード外）

- Stripe ダッシュボードで、有効なサブスクリプションが無いことを確認する（あれば解約・返金の判断）。その後、Premium の価格を「アーカイブ」して新規購入を止める
- App Store Connect でサブスクリプションの販売を停止する（アプリ側 spec 参照）
- 手動付与の2件（`premium_until`）はそのままでよい

## 未解決の質問

- チャットの回数制限を全員1日30問に揃えるか、1試合1問のままにするか、チャット自体を止めるか（D039 で未決。この spec では現状維持）
- 料金ページを数か月後にトップへリダイレクトするか
