> item155: 日次収集/URL補助のコードと隔離previewは [collection.md](collection.md) を参照。本番有効化は独立review/CI通過を条件として本人承認済み。実際の配信・初回実行結果はPR38と運用報告を参照。以下のCSV中心の記述はitem153/154で配信済みの基盤と保守手順を含む。

# 環境考察（item153、preview）

PR33〜35/items146・147・149はmain `245805a93776d6ace8513928eb9fa59912ddbff4`、両CI52227324214、Production `81445058-47a8-4e5e-b1c3-553de3c7d28e`で反映・公開確認済み。今回の環境考察は別item/branchで、本番schema・merge・deployの承認を含まない。

## 初版の操作

nav「環境」→7日/28日（同じ日数の前期間）、形式/レギュレーション/収集範囲を選ぶ。SPは次の対面を先、PCは入賞一覧を左/次の練習・考察を右に置く。推移は4/6週・凡例・単一系統、点のtap/Enter/Spaceと週別ボタンで件数/母数/差ptを読める。欠損週は0%にせず線をつながない。グラフは幅を計測して座標を再配置し、SPでも4/6週の全期間を横scrollなしで表示する。軸は13px、狭幅の週ラベルは11px（通常13px）を維持し、図全体の縮小で小さくしない。PCは最大660px。狭幅の点hit領域は隣週と重ねず、48px以上の週別データボタンでも選択できる。

系統→「型・対面座学」「構築の変化」。採用率は同じ型の構築取得数を母数とし、未取得は0に含めない。代表リストは各期間の取得済み1件で、全体平均ではない。カードIDで比較し、各60枚・増減0・増計=減計を検証する。構築データがなければ比較不可、片期間だけなら増減なし。

考察は外部AIを使わず「観測事実」「仮説」「次の練習」に分離したルール・テンプレ生成。同条件で+2pt以上を練習候補にし、母数50未満/系統10未満は参考表示（精度保証ではない）。原因・相性勝率・翌週順位やチーム未確認を捏造しない。関連座学は現在閲覧可能な実レコードだけを照合し、回別の共有contextを保持する。

「次回の練習に追加」は参加予定の練習を明示確認し、本人だけの候補へ保存する。重複は1件、取消でき、参加者全員の予定/提出デッキは変更しない。参加予定なし/根拠なし/保存状態取得不可では追加済みと断定しない。「座学の下書きにする」は保存する環境を明示し、根拠と出典を自分だけのdraftへ保存する。公開・共有は既存の明示操作に任せる。

## 取得・権限・境界

[取得条件と少数検証](sources.md)を参照。初版で動くのは管理者のCSV/手動取込だけ。自動fetch・日次cron・外部AI・有料サービスは追加していない。HTML adapterは保存済み少数HTMLの公式結果リンクを検査するだけで、ネット取得も記事本文の取込も行わない。取得できなくてもCSVで全機能を検証できる。

`metagame_events`に公式eventIDごとの正規化事実、`metagame_imports`に成功/失敗・request key・fingerprint、`metagame_practice_targets`に本人の練習候補を保存する。active会員のみ結果読取、adminのみ取込/履歴、練習候補は本人のみ。匿名/未承認/停止・他人の候補や非参加回への追加を拒否する。既存会員role/RLSや座学公開状態を変えない。新機能取得は画面単位で既存header/他画面を落とさない。

- canonical keyは公式eventID＋明示した結果識別（例top16-01）。順位の同率があり得るためrankだけで同定しない。
- 同じevent/resultは1件、出典URLと短い分類rawを各出典分保持。公式deckIDが同一eventで別結果に現れたら勝手に参加者同一とせず衝突として止める。別eventの同deckIDは別結果。
- 正規化済み系統/型とraw分類は別。source同士の名称や順序の違いは管理者が対応を確認する。公式ID一致だけで本文や分類の矛盾を上書きしない。
- 記事紹介枠はCSVのrecord_kind=articleで除外。イベント/結果/カードの構造と上限・日付・URL・60枚をserverでも検証する。HTML/選手名/投稿全文を保存しない。
- 1回2MB/64event/4096結果まで。importは管理者RPCで直列化し、全件transaction。request key再送は同じ応答、同一内容の再取込はevent revision無更新。失敗runは記録し、結果は全rollbackして最終成功を保持する。
- 初回失敗/データなし/部分取得/更新失敗を区別。ネット再読込の失敗では手元の最後の成功を保持し、最終成功日時と失敗を表示する。数値の架空fallbackはない。

CSVの列は `record_kind,event_id,event_date,event_title,format,regulation,coverage,result_key,rank,official_deck_id,family,variant,raw_classification,source_url,cards`。cardsはJSON配列 `[{"cardId":"card-001","name":"カード名","count":60}]` をCSV引用符でescapeする。これは合計検証の書式例で、実際の適法な構築とは主張しない。未取得は空欄。紹介行以外は必須項目を揃え、既存結果との不一致は反映せず履歴で確認する。

## 運用コストと限界

日次を想定した手動再実行・失敗履歴・冪等性までは実装したが、取込データの用意と出典条件確認は毎回人手が残る。sourceのmarkup/分類変更、event/result対応、カードID・60枚構築の取得率、矛盾の訂正確認が主な保守要因。初版は既存結果の訂正/削除を無条件に許さず衝突で止めるため、訂正は別の明示・review済み運用が必要。分類未確定を勝手に既知型へ推測しない。

読取は直近256大会までで、超えた場合は上限を表示し、最古日を部分取得の可能性がある境界として除外する。その日以前を含む期間は集計不可とし、前期間差・順位変化・採用率を捏造しない。欠損ではなく上限外として識別する。構築込みJSONの転送/クライアント集計が成長時のコストになるため、継続大量運用にはserver集計・構築の遅延取得・ページング・保持方針の設計が必要。snapshotの上限外や欠損を全大会集計と称さない。定期大量取得は許諾・条件と運用費用が確認できるまで開始しない。

## 検証と適用

UI担当の完成モックと事前受入を基準に実装。SP320/375/430/PC1440で条件/推移/型/構築/根拠/追加取消/座学draft、empty/no-cards/gap/stale、管理者再取込を実操作。unitで分母/前期間/重複/紹介除外/カード差分、隔離SQLと実Auth/RESTでadmin/会員/匿名/停止条件、衝突rollback、再送、60枚、本人練習候補を確認する。技術独立reviewでCSV P2を解消し、UI独立reviewでSP推移P2を解消。固定ce4bb18のSP320/375/430/PC1440公開実画面を再確認し、blocking指摘なし。SP全文考察が一覧前に長い点は非blocking改善候補として残す。

migration `202612280003_metagame_analysis.sql` は対象project・履歴・既存tableの非公開fingerprintを照合し、transactionのrollback予行と権限検証後に適用する。初期本番には結果を投入せず、取込0件は「まだ入賞結果がありません」と表示する。未適用RPCや取得失敗を空データや架空値に置き換えない。架空専用demoのみseedを持ちCSP connect-src none/端末内保存/本番非接続を維持する。本人Google・物理OS・実支援技術・本番実会員の操作は未検証。

独立技術reviewのCSV P2（閉じ引用符後の文字連結）を状態機械で修正し、delimiter/newline/EOF以外を拒否する。escaped quote/カンマ/quoted newline/CRLF/EOFとrank/eventID変形拒否をunitで確認し、構文失敗はRPC前に停止して成功済みdata・remote履歴・入力を保持する。

候補追加のserver応答が成功した後に一覧再取得だけ失敗した場合は「追加は完了」と明示し、成功応答の本人候補を保持する。追加/取消より古い一覧応答は候補状態を巻き戻さない。

比較期間は7日単位でも観測を確認し、28日比較の片側に観測のない週があれば、観測済み件数自体は示しても差pt/過去順位を計算しない。週に1件以上あることは全大会の網羅や統計精度の保証ではない。

## 本番リリースと切戻し（item154）

item153のpreview完成と、本番反映item154を分離する。PR36の本人承認済head `ce4bb18bac35bdae795dc99e5b437d9c492d6688` をmergeしたmainは `37bd392f7ced2438c074048e056cac911bef9363`。配信の最終SHA/CI/deploy IDと監査結果はPR36および本番反映報告に記録し、ここへ秘密情報・本人値・固定IDを載せない。

- schema追加は新規3tableと限定RPC/RLSだけ。既存会員・資料・画像・コメント・確認状態・Auth/siteURLに書換を行わない。同一snapshot内の既存全table fingerprint一致をtransaction内で検証し、migration本文のhashも照合する。
- `metagame_events` / `metagame_imports` / `metagame_practice_targets` の初期件数はすべて0。架空seedはdemo専用で本番へ投入しない。実データの取込開始は管理者が出典条件とCSVを確認して別途行う。cron/大量自動取得/有料AIは起動しない。
- 最終clean mainと同SHAの両CI成功をproduction guardで照合し、既存無料Pages Production/mainへ配信する。正規/固定URLの全asset bytes・security/cache headers・callback、匿名REST/RPC拒否とSP/PCの空表示を確認する。公開asset＋完全に隔離したAuth/REST fixtureは本人アカウントの実確認とは区別する。
- 適用前のtransaction rollback予行ではschema/history/権限と既存内容fingerprintの復元を確認する。公開後の障害では、機能表示を停止するforward修正または旧UI相当のrevertを新main/CI/guard経由で配信し、新tableの事実/履歴/本人候補を削除しない。未使用の追加schemaは残してよい。DDL削除を行うなら新tableが空で依存なしの再監査と別判断が必要。Authや既存資料を復旧目的で書き戻さない。
