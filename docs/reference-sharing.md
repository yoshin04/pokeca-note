# 練習回へ原本を参照共有する

配信運用は[現行手順](cloudflare-pages.md)を優先します。未mergeはpreview専用、本番はCI成功済みmainのみです。以下の配信・承認状況は各検証時点の履歴です。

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

[PR #4](https://github.com/yoshin04/pokeca-note/pull/4)・[PR #5](https://github.com/yoshin04/pokeca-note/pull/5)・[PR #6](https://github.com/yoshin04/pokeca-note/pull/6)は本人承認後に依存順でmainへmergeした。現在の配信sourceは最終main `c27490bc4befee12157172e5cd4847fc99da2a08`、本番は[既存Pages](https://pokeca-note.pages.dev/)、固定deploymentは[688d45a7](https://688d45a7.pokeca-note.pages.dev)。[main配信記録](production-deployment.md#main統合後の配信2026-12-21)を参照。

- 型/lint/unit37件/依存境界/通常build/公開source監査/cloud設定隔離/Pages build隔離が成功。
- 隔離GitHub Supabaseで11ファイル220 assertionsが成功し、新規参照共有のAuth/REST/Storage、12並列共有の関連一件・資料一件・画像不変、原本編集反映、参照画像のみのsigned取得、非参加/未承認拒否、レビュー、共有解除、参加取消、DB先行削除と回収記録の再試行を確認した。旧非公開コピー/独立した旧固定版/会員・session回帰も成功した。
- コア会員による他回レビュー拒否、private再変更後のgrant維持、旧null-target非公開コピーRPCの互換も成功。
- 375px/1440pxの新規2件で同tick共有連打、関連一件・資料一件、原本保存再編集、練習から最新原本を開く、回別レビュー、共有解除と元保持、削除確認・元削除を確認。既存モバイル4件と明示保存5件も成功。LAN origin未指定の任意1件はskip。
- 監査済み公開buildで320/375/1440pxの画像初回保存→共有連打→同じ原本の再編集→練習から最新を開く→共有解除の3件が成功。375/1440pxで実配信CSV/PNGを使う既存メガ候補/保存再編集2件も成功。Auth/REST/Storageはブラウザ内の架空fixtureへ隔離し、本人データへ書き込まない。
- SP/PC撮影画面を実見し、横overflowなしを確認した。実スマホ/OS IME/本人Google操作は未検証。

隔離CI初回で原本行のSELECT拒否を検出し、既存INSERT RETURNING用のinline policyを保持したままgrant用policyを追加して解消した。HTTP fixtureの必須location漏れ、旧コピー件数の期待、外部デモサーバ前提と旧表示文言も修正した。最終の実DBブラウザ回帰は17件成功、任意のローカル画像資材2件と実LAN1件は環境条件によりskip。[main配信sourceのCI](https://github.com/yoshin04/pokeca-note/actions/runs/50730015566)は両job成功で、実DBの保存前画像・応答喪失後の再送・再編集・レビュー・旧資料保全・レギュ/メガ・ローカルPKCE等も含む。

クラウドは既存pokeca名、二つのcloud envのref一致、前migration、旧snapshotの元ID列とdocuments自己参照FKなし、非公開バケットをread-only監査した。rollbackリハーサル後に `202612210001` をtransactionで適用し、既存documents/decks/deck_types/profiles/threads/comments/legacy_archives/legacy_deck_links/snapshot_jobsとStorage metadataの前後fingerprint不変を確認した。threadsの追加practice_idは比較時だけ除外して既存内容を照合した。既存の座学・重複・旧固定版・実画像を削除/統合/更新せず、試験用データもcloudへ作成していない。適用後のmigration checksum・RLS・Storage・レビュー等14条件が成功した。

既存無料Pagesへ静的5ファイルを配信し、HTML/JS/CSSが監査済みdistとbyte一致、CSP・nosniff・callback 200/no-storeを確認した。本番URLの12 browser試験が成功し、320/375/1440pxの画像初回保存→参照共有→原本再編集→共有解除、Auth/callback/会員表示、実CSV/PNGのメガ候補回帰を確認した。Auth/REST/Storageは架空fixtureであり、実本人データの操作試験とは区別する。実クラウドの匿名23条件（17テーブル・4RPC・2Storage一覧）は空または拒否だった。本番SP/PCの画面も撮影して実見した。画像は公開差分へ同梱しない。

直前の正常配信は[固定URL 850bc0e7](https://850bc0e7.pokeca-note.pages.dev)、source `5541138841164742a97976656241dc3d9cbbdfdb`。今回と同じ参照共有機能のため、保持中のdeploymentへPagesだけRollbackできる。追加DB/grant/回別レビュー/回収記録を破棄しない。約973KBのJS chunk警告、signed URLの期限内残存、既取得内容の端末cache、実機OS IME/本人Google未検証は継続する。

## ローカル環境の復旧状況

Docker APIとlocalhost PostgreSQLが期限付き確認で応答しなかった。本人はDocker Desktop通常再起動とpokeca専用ローカル検証データ整理を承認した。45秒の通常再起動が停止待ちで失敗し、その後アプリ終了要求、パスを再照合したDockerプロセスへのSIGTERM一回、再起動要求を実施した。main backendが残りsocketは接続拒否となったため、自動復旧をそこで停止した。

SIGKILL/全体prune/factory reset/volume・container削除/DB resetは行っていない。source/env/OAuth設定/本番鍵/他projectの保存データは保持した。container/volumeの所有照合ができないためローカルデータ整理も未実施で、Auth ID/sessionを今回初期化していない。他containerの復帰は確認不能。既存PC/LANのフロントエンドは未操作で、実DB利用にはDocker復旧後の再確認が必要。後日pokeca専用DBをresetするとローカルAuth/sessionも失効するため、ローカルブラウザで再ログインする。クラウドを代替の試験用DBとして使わない。
