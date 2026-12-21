> 新規練習共有については[ADR 0004](adr/0004-reference-practice-sharing.md)で原本参照へ変更します。以下のsnapshot説明は旧共有資料と非公開下書きコピーの履歴・互換手順です。

# Architecture
静的SPA（React/Vite + strict TypeScript）がSupabaseへ匿名公開キーとユーザーJWTで接続します。AuthはGoogle provider。Postgres RLSが資料・座学ライブラリ検索・レビューの境界で、Storageは非公開bucket二種です。service_roleはブラウザに渡しません。デモはlocalStorage専用で常時表示し、実接続失敗時にデモへ自動退避しません。

## 資料と種類
資料の本文はTiptap JSON 1つと検索用plainです。対面/動画の見出しも本文内に自由記述し、使用/相手のデッキ種類・タグ・環境・URL等だけをメタ情報に置きます。種類は保存時の記述子を保持し、マスター変更を過去資料へ自動適用しません。旧構築のデータと画像は互換保管のために残し、通常UIで入力を要求しません。

## 回共有・新環境複製のコピー手順
1. begin_snapshot RPCが所有者・参加・revisionを検証し、本文/metadataを固定。元資料に属する添付（旧資料では構築添付の互換コピーも含む）だけを許可し、別文書の画像パスを拒否します。共有先専用パスへ書き換えた資料と、所有者のみ閲覧できるcopy manifestを同一DB transactionで作ります。資料はpublished=falseのため参加者へ未公開です。
2. クライアントは通常JWTでStorage copy APIを呼びます。RLSはmanifestの指定宛先へのinsertだけ許可します。ブラウザへ特権キーは入りません。コピー元の削除/通信中断時は失敗し、非公開のまま画像を回収します。
3. finish_snapshot RPCが全画像オブジェクトの存在と現在の参加を検証してpublished=trueにし、manifestを消します。共有本文・metadata・画像は元と独立し、共有版への更新/削除はRLSで拒否します。元編集や削除でも別回を露出しません。
4. 回収失敗時はmanifestと非公開準備版が残り、「未完了の共有を回収」で再実行できます。公開されません。コピー途中の強制終了時も同様です。StorageとPostgresに分散transactionがないため、この二段階の可視性制御を採用しています。

共有先nullは同じコピー手順で新しい非公開の編集可能な複製になります。複製後に新環境を選んで保存します。回共有はsnapshot=trueで固定されます。新しい環境レコードと現行pointerを分け、現行変更が過去の環境・資料・回を更新することはありません。

## レビューと編集
新しいレビューは統合本文のdocument_idに紐づき、文書・revision・全文・Unicode位置・引用を照合します。旧場面のscene_id/context/引用/返信は変更せず、統合本文へ自動追従しないことを明示します。

旧資料はunifiedBody投影で本文末尾へ対面項目/ターンを表示し、所有者の保存時だけunifiedBodyVersion=1にします。before-update triggerが統合前のbody/plain/metadata/revisionをlegacy_archivesへ1回だけ保管し、共有されるmetadataから非表示の旧項目を除去します。保管領域は所有者だけがSELECTでき、管理者にも他人の保管領域を見せません。固定版はDB上書きせず表示投影だけを使います。保存されていない投影への新規引用は拒否し、全体/既存スレッドの返信は可能です。デモも同じ保管/除去をlocalStorageで行います。

保存時のedit_document RPCは行lockとexpected_revisionで古い編集の上書きを拒否します。共同編集/自動マージは行いません。ログイン利用者が変わると画面の資料とエディタを消し、window focusまたは手動更新時にもRLSで再取得します。

## 管理
役割変更、環境追加/現行変更、参加取消、共有確定はDB内で役割/所有を検証するRPCです。自己昇格は拒否。初回admin設定はローカルSQLで行い、秘密情報は端末上で管理します。資料編集は所有者のみ、大会反省は非公開、参加取消後は過去資料も拒否します。Storage signed URLは120秒で失効するため取消直後に最大120秒の残存があります。

## 形式とデッキ種類
形式はスタンダード/エクストラ。現行標準pointerは新規の初期値にだけ使用。既存環境IDを保持し、通常形式フィルターは過去標準を除外しません。エクストラのmarksは空配列、latest_markはnullです。

deck_typesは系統/型/名称/文字アイコンを保持し、owner=nullの共通初期種類と本人専用種類を区別。本人専用は本人だけが閲覧/編集し、共通変更は管理者を照合するedit_deck_type RPCだけです。新しい資料はused_type/opponent_typeに保存時の最小記述子を持ち、from/toに検索用の系統/型を保存します。マスター編集は過去資料へ遡及しません。

旧decksのidを維持した互換種類を移行時に作り、旧行/カード/コード/画像は削除しません。資料の旧構築関連は新仕様保存時に本人専用legacy_deck_linksへ保管し、共有metadataから除去します。旧共有スナップショットはそのままです。カードビルダーの旧コード/列は保管用で、通常UIからは参照しません。

## ソースの責務と依存方向

ソース配置・ports・composition root・汎用UI・依存lintは [ソース構成](../architecture.md) と [ADR 0001](adr/0001-clean-boundaries.md) を参照してください。この文書のRLS・Storage・snapshot境界は構成変更後も維持します。
