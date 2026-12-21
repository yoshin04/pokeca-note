# 練習回へ原本を参照共有する

PR #5（明示保存・保存前画像）の上に積む変更。PR #4のレギュレーション/メガ改善も含む。mergeはしない。配信済みsource `2405dcf0b57ad25ce9e0c0e4cf35f395224345fa` の改善を保持する。

## 使い方と権限

座学の詳細で参加している練習回を選び「元資料を参加者に共有」を押す。同じ回・同じ原本は何度押しても一つの関連になる。本文・画像のコピーや通常一覧への別資料の追加はしない。原本の保存済み編集は共有先でも同じIDの資料へ反映する。表示中の別端末は画面への復帰・再読込で最新を取得する。未保存編集は共有しない。

共有原本はprivateのままでも閲覧grantを持つ有効会員の現在の参加者が読める。scopeだけをpracticeへ変えたり、元資料を別回へ移したりしない。コア共通資料の既存閲覧権限は従来どおり。所有者以外に原本編集や再共有を許可しない。

レビュー投稿時に原本側か対象の回を明示する。原本の非公開レビューや別回レビューはgrantのみの閲覧者へ渡さない。原本をcoreで読める会員も非参加回のレビューを読めない。既存レビューは回なしのまま保持し、推測で回へ割り当てない。

練習終了後も参加が残る限り読める。参加取消・共有解除・会員停止・未承認・session失効はDB/RLSとStorageで拒否する。解除しても原本とレビューは残り、再共有/再参加を明示すると当該回のレビューが再表示される。既発行signed URLは期限まで残り得て、端末へ既に取得した内容の遠隔消去はしない。

「この回の共有から外す」は関連だけを外す。「元資料を削除」は原本と原本レビューを削除し、すべての参照共有から読めなくする。削除前に影響する共有回数を表示し、DBが最新のrevisionと共有先集合を再照合する。画像はDB削除成功後に回収し、失敗時は一覧の「削除済み画像の回収を再試行」を使う。DB削除失敗時に画像は触らない。旧共有資料は元削除でも独立して残る。

## 旧共有資料と移行

追加migrationは `202612210001_practice_study_references.sql`。既存documents/snapshot/画像/レビュー本文を更新しない。旧snapshotには元ID FKがなく、今回証明可能な由来対応はない。タイトルや本文一致による統合、複製元の推測、自動削除はしない。削除対象の既存重複は本人未指定なので触らない。

旧snapshotは一覧に「旧共有資料（固定版）」、練習内では「旧共有資料」と表示し、固定内容・既存参加RLS・独立画像を保持する。原本の編集を旧版へ反映することはしない。旧版から新原本への自動リンクもしない。新規練習コピーは旧API経由も拒否する。既存の未完了コピーは回収可能に残す。非公開の新環境用下書きコピーは引き続き別操作で利用する。

## 適用とrollback

1. ローカル専用Supabaseで全migration、pgTAP、Auth/REST/Storage統合を確認する。クラウドを検証用に使わない。
2. cloud変更時は既存pokecaの明示refとcloud env/linked ref/プロジェクト名を非公開で照合し、schema履歴が `202612200002` まで適用済みか確認する。値を公開ログへ出さない。
3. transaction内に既存documents/decks/deck_types/profiles/threads/comments/Storage metadataの前後fingerprintを比較する。threadsの追加practice_idはnullとして正規化して比較する。既存データに差があればrollbackして停止する。
4. 同じmigrationを最初はrollbackリハーサルし、成功後だけcommitしschema履歴へ記録する。Auth/課金/会員や実Storageオブジェクトを変更しない。
5. 型・lint・unit・公開source/dist監査・build・SP/PC導線・CIを確認して既存無料Pagesに静的ファイルだけ配信し、source commitとasset一致を記録する。

緊急時はまず既知の正常Pagesへ戻す。新しいDB構造とgrant/回別レビュー/画像回収記録は保持する。旧クライアントの練習snapshot共有は明示エラーとなるが、通常保存・再編集と非公開コピーは互換。古い画面から原本を画像先行で削除しようとしても参照画像は削除されない。旧画面からの直接DB削除は閉じたままにし、修正版で安全に操作する。

DBで新規共有を停止する必要がある場合は[限定停止SQL](../supabase/operations/pause-reference-sharing.sql)をtransactionで適用する。grant/本文/回別レビュー/画像回収記録をdropしない。この停止は新しいgrant経由の閲覧も閉じるため既存の原本private/coreと旧snapshotへの権限へ戻り、原本所有者の閲覧は残る。復旧はmigrationの関数定義を監査して再適用する。履歴全体や既存データの逆移行をしない。

## 検証状態

[PR #6](https://github.com/yoshin04/pokeca-note/pull/6)をPR #5上のdraftで作成した。型/lint/unit37件/依存境界/通常build/公開source監査/cloud設定隔離/Pages build隔離は成功。375px/1440pxの新規2件で同tick共有連打、再送後の関連1件・資料1件、原本保存再編集、練習から最新原本を開く、回を選ぶレビュー、共有解除と元保持、削除確認・元削除を確認した。画像を含む従来の明示保存5件も成功。SP/PC撮影画面を実見し横overflowなしを確認した。DB/RLS/Storageはローカル環境の復旧待ちで、隔離GitHub CIへ全pgTAPとAuth/REST/Storage統合を追加した。クラウドDBと既存Pages（`https://pokeca-note.pages.dev/`）はまだ変更していない。

追加pgTAPとHTTP/Storage scriptは検証待ちであり、記載したシナリオを成功済みとは扱わない。実スマホ/OS IME/本人Google操作も未検証。

ローカルDocker APIと既存localhost PostgreSQLは期限付き確認で応答しなかった。本人がDocker Desktopの通常再起動とpokeca専用ローカル検証データの整理を許可した。復旧時は対象project/container/volumeを照合し、他projectやcloudデータは対象外とする。ローカルDB resetを行う場合、試験Auth ID/sessionも失効し、ローカルブラウザの再ログインが必要になる。source/env/OAuth設定・本番鍵は保持する。実施結果と復帰状態は追記する。

Docker Desktop通常再起動は45秒の期限で停止が完了せず失敗した。backend/virtualization/UIプロセスが残り、Docker API/既存DBの復帰は未確認。強制kill・全体prune・factory reset・volume/container削除・DB resetは実施していない。したがって今回の作業によるlocal Auth/sessionの初期化は行われていない。既存LAN/PCサービスは未操作で、実DBを使う操作はDocker復旧後の再確認が必要。

追加のデモ回帰では既存モバイル導線4件と参照共有2件が成功し、LAN origin未指定の1件はskipした。通常終了要求とパスを照合したDockerプロセスへのSIGTERMを一度実施して再起動を要求したが、main backendが残存しsocketは接続拒否となったため強制停止は行わず復旧を停止した。対象container/volumeの列挙も不能なためlocal検証データの整理は未実施。

隔離CI初回では213 assertions中4条件が失敗し、旧migrationがdocumentsのSELECT policyをinline化していたためcan_read helperの更新だけでは原本行を読めないことを確認した。INSERT RETURNINGの互換policyを保持したままgrant用SELECT policyを追加して修正し、再検証する。
