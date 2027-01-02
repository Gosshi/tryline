# Claude の調査結果を自動で登録する

Owner 依頼（2027-01-02「早めて作る」）。D043 の切り替えで使う。

## 背景
Owner が週3回 `/ops/facts` に貼っている調査結果を、Claude の定期実行から直接登録する。

## スコープ
対象: 登録用の API、専用の鍵、自動登録だけの検査。
対象外: 定期実行の指示文の切り替え（1/11 の判定後）、`/ops/facts` の変更。手で貼る道は予備として残す。

## データモデル変更
なし。`match_sourced_facts.metadata.entry_path` に `claude_research` を使う。

## API サーフェス
`POST /api/research/facts`

- 鍵: `X-Research-Token` ヘッダー。サーバーの `RESEARCH_INGEST_TOKEN` と照合する。未設定または32文字未満なら常に 404
- 入力: `{ "text": "<1試合分の調査結果>", "dryRun": false }`。text は `/ops/facts` と同じ形で 20,000 字まで
- `dryRun: true` は検査だけで、保存も生成もしない
- 応答: 保存数、重複数、保存しなかった出典、読み飛ばした行、生成の有無。記事の生成は応答の後に動く

**1回に1試合。** 記事の生成が1試合で数分かかるため、試合ごとに分ける。

断る条件（何も保存しない）:
| 条件 | 応答 |
|---|---|
| 試合の見出しが1つでない | 400 `one_match_heading_required` |
| 事実が無い、または 15 件を超える | 400 `no_facts` / `too_many_facts` |
| 試合が無い | 404 `match_not_found` |
| 記事を作らない大会 | 400 `competition_has_no_articles` |
| 開始まで3日より先、終了から7日より前、または開始後で未終了 | 400 `match_out_of_window` |
| 同じ試合・同じ種類を登録済み | 409 `already_registered` |

出典の条件: https で、調査で禁じているサイト（`docs/chatgpt-prompts/README.md`）と Tryline 自身は使わない。その出典の事実だけを外す。存在確認を断る出典（401・403・429）も保存しない。

## UI サーフェス
なし。

## LLM 連携
既存の `generateMatchContent` を1試合につき1回。今の貼り付けと同じ回数で、二重登録を断るので費用は増えない。

## 受け入れ条件
- 鍵が無い、違う、未設定、短い時は 404 で、DB を読まない
- 上の表の条件で保存も生成もしない
- 新しく保存した事実が無い時は生成しない
- 手で貼った時の動きは変わらない
- 本番で、鍵なしの呼び出しが 404、`dryRun` が成功する

## 未解決の質問
なし
