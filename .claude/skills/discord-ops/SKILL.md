---
name: discord-ops
description: Discord文面と事実入力運用。「Discordに流す文面」「事実入力を確認」「Discord運用」と言われたら起動。配信通知・運用アラート・手動事実入力を区別する。
---

# discord-ops

共通参照: [運用方針と測定基準](../today/references/operating-baseline.md)。

送信はOwner。自動化の変更は仕様書を通してCodexへ渡す。
- D027/PR #757でニュースリンク収集・その通知・コンテキストメニュー入力は停止済み。D041で記事の公開通知も廃止決定（specs/fix-content-generation-waste.md）。ops障害通知、X投稿の催促、Ownerのスラッシュコマンド事実入力は別機能で残す。
- D026の例外は`app/api/discord/interactions/route.ts`のURL存在確認に限定する。HEAD/必要時GETで本文を読まず確認する既存仕様を参照し、汎用ニュース取得に流用しない。
- Ownerの手動事実は自動取得allowlistとは別の判断経路。URLが200でもその事実が載っているとは保証されないため、Ownerの確認内容と出典を対応づける。
- 事実入力の候補には対象match_id、pre/postの区別、短い事実、出典URL、確認時刻を揃える。推測でDBに追加しない。
- ops通知は件数だけでなく重大度、match_id/公開URL、失敗段階、安全な理由、最初/最後の発生、次の行動を含める。APIキー、個人のメール、決済情報、生エラーは書かない。
- 他サーバー向け文面はその場のルールを確認し、事実＋用途の説明＋必要なリンクにする。15語超・同一ソース複数回の引用を避ける。

出力は用途別の完成文面、根拠、送信対象、未確認事項。D027の完了済み停止作業を再提案しない。通知が行動につながったかはincident-postmortemで追う。
