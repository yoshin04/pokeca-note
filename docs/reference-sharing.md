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
2. cloud変更時は既存pokecaの明示refと作業先とworkspaceのcloud env内ref・プロジェクト名（linked refが存在すればそれも）を非公開で照合し、schema履歴が `202612200002` まで適用済みか確認する。値を公開ログへ出さない。
3. transaction内に既存documents/decks/deck_types/profiles/threads/comments/Storage metadataの前後fingerprintを比較する。threadsの追加practice_idはnullとして正規化して比較する。既存データに差があればrollbackして停止する。
4. 同じmigrationを最初はrollbackリハーサルし、成功後だけcommitしschema履歴へ記録する。Auth/課金/会員や実Storageオブジェクトを変更しない。
5. 型・lint・unit・公開source/dist監査・build・SP/PC導線・CIを確認して既存無料Pagesに静的ファイルだけ配信し、source commitとasset一致を記録する。

緊急時はまず既知の正常Pagesへ戻す。新しいDB構造とgrant/回別レビュー/画像回収記録は保持する。旧クライアントの練習snapshot共有は明示エラーとなるが、通常保存・再編集と非公開コピーは互換。古い画面から原本を画像先行で削除しようとしても参照画像は削除されない。旧画面からの直接DB削除は閉じたままにし、修正版で安全に操作する。

DBで新規共有を停止する必要がある場合は[限定停止SQL](../supabase/operations/pause-reference-sharing.sql)をtransactionで適用する。grant/本文/回別レビュー/画像回収記録をdropしない。この停止は新しいgrant経由の閲覧も閉じるため既存の原本private/coreと旧snapshotへの権限へ戻り、原本所有者の閲覧は残る。復旧はmigrationの関数定義を監査して再適用する。履歴全体や既存データの逆移行をしない。

## 検証状態

[PR #6](https://github.com/yoshin04/pokeca-note/pull/6)はPR #5上のstackで、mergeしない。

- 型/lint/unit37件/依存境界/通常build/公開source監査/cloud設定隔離/Pages build隔離が成功。
- 隔離GitHub Supabaseで11ファイル213 assertionsが成功し、新規参照共有のAuth/REST/Storage、12並列共有の関連一件・資料一件・画像不変、原本編集反映、参照画像のみのsigned取得、非参加/未承認拒否、レビュー、共有解除、参加取消、DB先行削除と回収記録の再試行を確認した。旧非公開コピー/独立した旧固定版/会員・session回帰も成功した。
- コア会員による他回レビュー拒否とprivate再変更後のgrant維持、旧null-target非公開コピーRPCの互換を追加し、最新headで再検証中。
- 375px/1440pxの新規2件で同tick共有連打、関連一件・資料一件、原本保存再編集、練習から最新原本を開く、回別レビュー、共有解除と元保持、削除確認・元削除を確認。既存モバイル4件と明示保存5件も成功。LAN origin未指定の任意1件はskip。
- 監査済み公開buildで320/375/1440pxの画像初回保存→共有連打→同じ原本の再編集→練習から最新を開く→共有解除の3件が成功。375/1440pxで実配信CSV/PNGを使う既存メガ候補/保存再編集2件も成功。Auth/REST/Storageはブラウザ内の架空fixtureへ隔離し、本人データへ書き込まない。
- SP/PC撮影画面を実見し、横overflowなしを確認した。実スマホ/OS IME/本人Google操作は未検証。

隔離CI初回で原本行のSELECT拒否を検出し、既存INSERT RETURNING用のinline policyを保持したままgrant用policyを追加して解消した。HTTP fixtureの必須location漏れも修正済み。実DBブラウザ回帰の追加初回では15件が成功し、旧コピー件数の期待と外部デモサーバ前提の2件が失敗したため、新仕様の件数とCI内デモ起動・現行表示へ合わせて再実行中。任意のローカル画像資材2件と実LAN1件は環境条件によりskipする。

クラウドは既存pokeca名、二つのcloud envのref一致、前migration、旧snapshotの元ID列なし、非公開バケットをread-only監査した。まだschema適用と既存Pages（`https://pokeca-note.pages.dev/`）の配信はしていない。

## ローカル環境の復旧状況

Docker APIとlocalhost PostgreSQLが期限付き確認で応答しなかった。本人はDocker Desktop通常再起動とpokeca専用ローカル検証データ整理を承認した。45秒の通常再起動が停止待ちで失敗し、その後アプリ終了要求、パスを再照合したDockerプロセスへのSIGTERM一回、再起動要求を実施した。main backendが残りsocketは接続拒否となったため、自動復旧をそこで停止した。

SIGKILL/全体prune/factory reset/volume・container削除/DB resetは行っていない。source/env/OAuth設定/本番鍵/他projectの保存データは保持した。container/volumeの所有照合ができないためローカルデータ整理も未実施で、Auth ID/sessionを今回初期化していない。他containerの復帰は確認不能。既存PC/LANのフロントエンドは未操作で、実DB利用にはDocker復旧後の再確認が必要。後日pokeca専用DBをresetするとローカルAuth/sessionも失効するため、ローカルブラウザで再ログインする。クラウドを代替の試験用DBとして使わない。
