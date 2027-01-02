# Codex 指示書: シックス・ネーションズの表記をそろえる

仕様書: `specs/fix-six-nations-japanese-name.md`（文言と受け入れ条件は仕様書を正とする）。Owner 承認済み（2027-01-02）。

`AGENTS.md` の規約に従う。最新の `origin/main` からブランチを切る。この指示書と仕様書がまだ main に無いときは、`origin/claude/bold-archimedes-a09rxb` から `git show` で読み、仕様書 2 ファイルも同じ PR に入れる。仕様書とコードが食い違っていたら、進めずに報告する。

## やること

1. 仕様書の表の 5 か所の文言を直す
2. マイグレーションを 1 本作る。書き方は `supabase/migrations/20261114000000_rename_league_one_teams_2026_27.sql` を参考にする
3. `supabase/seeds/competition-guides.sql` の表記を直す
4. 大会名の期待値が変わるテストを直し、仕様書の題名と説明を確かめるテストを足す

## 間違えやすいところ

- `competitions.name_ja` が対応表より優先される。コードだけでは本番のシーズンページは変わらない
- 適用済みのマイグレーションは書き換えない
- 「ネーションズチャンピオンシップ」「オータムネーションズ」は別の大会なので変えない
- 説明文に残す旧表記まで置き換えない

## 検証

- `pnpm tsc --noEmit`・`pnpm lint`・`pnpm test`・`pnpm build` の結果
- 幅 390 と 1280 の `/c/six-nations/2027` とヘッダーメニューの画面
- 本番 DB への書き込みと LLM の呼び出しはしない。マイグレーションの適用とマージは Owner
