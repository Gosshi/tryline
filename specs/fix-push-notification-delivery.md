# 端末通知が届かない 3 つの原因を直す

## 背景

登録端末は 5 台。直近 60 日（2027-01-01 実測）の送信記録は、試合前 24 件・プレビュー 42 件・レビュー 53 件だが、実際に送った数は 0・15・18。届いているのは「お気に入り無し」の 1 台だけである。原因は 3 つあり、互いに独立している。

### 原因 1: お気に入りチームの形式が合っていない

- アプリは `team_short_code.toLowerCase()`（`nzl`、`rsa`、`arg`）を `team_slugs` として登録する（tryline-mobile `app/onboarding.tsx:55`、`src/settings/FavoritesEditor.tsx:42`）
- サーバーの `getTokensForMatch`（`lib/push/notifications.ts`）は `teams.slug`（`new-zealand` 等）とだけ比べる
- そのため **お気に入りを選んだ 3 台には、登録以来 1 通も一致していない**。略号で照合していれば、送信記録のある試合だけでも延べ 49 件が対象だった（端末×試合×種類、1 回の上限 3 件を考慮しない数）

`teams.short_code` は全チームで値があり、小文字にしても重複せず、他チームの `slug` とも衝突しない（2027-01-01 に本番で確認）。

### 原因 2: 定期実行が間引かれている

`cron-send-prematch-notifications` は毎時の予定だが、実際は 1 日 3〜4 回しか起動していない（直近 7 日で 28 回、予定 168 回）。30〜90 分前の帯を通り過ぎた試合には永久に送られない。リーグワンは過去 30 日の 18 試合のうち 4 試合しか処理されていない。

### 原因 3: 時刻未定の試合に「まもなくキックオフ」を送る

`kickoff_time_tbd = true` の試合は仮の時刻（09:00 JST 等）で入っている。直近 60 日で URC の 10 試合が、この仮の時刻で処理された。今は原因 1 のために誰にも届いていないが、**原因 1・2 を直すと誤った通知が実際に届く**。今後の予定では URC 82/82、プレミアシップ 44/50、リーグワン 23/89 が時刻未定。

## スコープ

対象: `lib/push/notifications.ts`、`app/api/cron/send-prematch-notifications/route.ts`、`app/api/cron/send-content-notifications/route.ts`、`lib/llm/notify.ts`（関数を 1 つ追加）、`vercel.json`、`.github/workflows/cron-send-*.yml` 2 本、テスト。

対象外:
- アプリの改修、`/api/v1/push/register` の入力・保存形式。サーバー側で両方の形式を受けるので、公開済みの全バージョンに効く
- `expo_push_tokens` の既存行の書き換え
- 他の定期実行の移行（live-pipeline 等）。通知で効果を確かめてから別に判断する
- お気に入り無しの端末に試合前通知を送らない現行仕様、1 回 3 件の上限、プレビュー 22:30 の枠、通知文
- `/api/v1/me/favorites`（下の「別件」）

## データモデル変更

なし。

## API サーフェス

### 1. お気に入りの照合（`lib/push/notifications.ts`）

`teamsForMatch(match)` が、両チームの `slug` と `shortCode.toLowerCase()` を返す（空文字は除く。計 2〜4 個）。`getTokensForMatch` は、端末の `team_slugs` を小文字にしたうえで、そのいずれかを含めば対象にする。

記事通知の経路は、今 `mapContentRow` が `shortCode: ""` を入れている。次を直す。
- `getRecentPublishedContentRows` の select の `home_team`・`away_team` に `short_code` を足す
- `ContentNotificationRow` の型に `short_code: string` を足す
- `mapContentRow` で `shortCode` に入れる

### 2. 時刻未定の除外（`send-prematch-notifications/route.ts`）

`sendPrematchPushNotifications` に渡す前に、`match.kickoffTimeTbd` が true の試合を除く（引退大会の除外と同じ場所）。**除いた試合は送信記録にも残さない**（後で時刻が確定したら送れるようにする）。

### 3. 定期実行を Vercel に移す

`vercel.json` の `crons` に足す。既存の `weekly-digest` は変えない。

```json
{ "path": "/api/cron/send-prematch-notifications", "schedule": "*/30 * * * *" },
{ "path": "/api/cron/send-content-notifications", "schedule": "*/30 * * * *" },
{ "path": "/api/cron/x-post-reminders", "schedule": "10,40 * * * *" }
```

- 3 つとも既に GET で、`assertCronAuthorized` が `Authorization: Bearer <CRON_SECRET>` を検証する。Vercel の定期実行は環境変数 `CRON_SECRET` を同じ形で付けるので、認証の変更は不要
- 試合前通知は 30〜90 分前の 60 分の帯を 30 分ごとに見るので、1 試合につき約 2 回機会がある。1 回欠けても送れる。送信済みは `push_notification_log` で除かれる
- GitHub Actions の `cron-send-content-notifications.yml` と `cron-send-prematch-notifications.yml` は、**`schedule` だけを消し、`workflow_dispatch` を残す**（手動の復旧用）。両方を動かすと、送信から記録までの間に重なったとき二重に届く

### 4. 失敗の連絡

GitHub Actions の失敗メールが無くなる代わりに、`lib/llm/notify.ts` に `notifyPushDeliveryFailed(kind: "prematch" | "content", summary: PushCronSummary)` を足し、既存の `postOpsAlert` で Discord に送る。両 route で `summary.failedMatches > 0` のときだけ、500 を返す前に呼ぶ。

文面: `⚠️ 端末通知の送信に失敗 [prematch]` の次の行に `失敗 {failedMatches}試合 / 送信 {sentNotifications}通`。端末のトークンは載せない。連絡自体が失敗しても、route は今までどおり 500 と summary を返す（例外を投げない）。

## UI サーフェス

なし。

## LLM 連携

なし。

## 受け入れ条件

既存のテスト: `tests/api/ios-push-cron.test.ts`、`tests/api/retired-prematch-notifications.test.ts`。既存の期待値は変えない（フィクスチャに `short_code`・`kickoffTimeTbd` を足すのはよい）。

1. `team_slugs: ["jpn"]` の端末に、`slug: "japan"`・`shortCode: "JPN"` の試合の**試合前・プレビュー・レビュー**が届く（3 種類とも個別にテスト）
2. `team_slugs: ["japan"]` の端末にも今までどおり届く。`["nzl"]` の端末には日本 対 フランスが届かない
3. `team_slugs: ["jpn", "japan"]` の端末に、同じ試合の通知は 1 通だけ
4. `getRecentPublishedContentRows` の select が `home_team` と `away_team` の両方で `short_code` を取っている
5. `kickoffTimeTbd: true` の試合は `sendPrematchPushNotifications` に渡らない。false の試合は渡る
6. `vercel.json` を読むテスト: 上の 3 本が path・schedule とも一致し、`weekly-digest` の行が残っている。`crons` の全 path に対応する `app/api/cron/<名前>/route.ts` があり、`GET` を export している
7. 2 本の workflow に `schedule:` が無く、`workflow_dispatch:` がある
8. `failedMatches > 0` のとき、両 route で Discord への連絡が 1 回呼ばれ、500 と summary が返る。連絡が例外を投げても 500 と summary が返る。`failedMatches = 0` では呼ばれない
9. **壊して落ちる確認**（PR 本文に出力を貼り、変更は戻す）: (a) 照合から `shortCode` を外す → 条件 1 の 3 つが落ちる、(b) `mapContentRow` の `shortCode` だけ `""` に戻す → 条件 1 のプレビューとレビューが落ちる、(c) 時刻未定の除外を外す → 条件 5 が落ちる
10. `pnpm tsc --noEmit`・`pnpm lint`・`pnpm test`・`pnpm build` が通り、CI が緑

## マージ後の確認（Claude Code が行う）

1. Vercel の Settings → Cron Jobs に 4 本あること（Owner の画面か、ログイン済みの CLI で）
2. 次の試合日に、時刻が確定している全試合で `push_notification_log` の `prematch` の行があること。行の `sent_at` がキックオフの 30〜90 分前であること
3. 時刻未定の試合に、マージ後の `prematch` の行が 0 件であること
4. Owner の端末のお気に入りのチームが出る試合で、`sent_count` が 1 以上であること

## 別件（この spec では直さない）

`PUT /api/v1/me/favorites` は `teams.slug` に無い値を拒否する。アプリが略号を送っているなら、ログイン済みの利用者はお気に入りを保存できない。本番の `user_profiles` は 14 人中 13 人がお気に入り 0 件で、これと矛盾しない。ただし実機では未確認。

## 未解決の質問

なし。
