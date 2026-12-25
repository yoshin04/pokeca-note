# 練習回への参加者追加

練習回の作成者が「詳細・参加者・資料」から追加します。管理者には既存の管理者専用会員一覧を表示し、会員名の部分一致検索、行全体を押せる複数選択、役割・会員状態・参加済み表示を提供します。少人数なら検索せず選択できます。検索で非表示になった選択も保持し、選択数を表示して「選択したN人を追加する」で確定します。選択しただけ、Enter、IME確定では追加しません。

アプリへの招待・承認とは別です。未承認・停止中・参加済みの行は選べません。既存の管理者以外への会員一覧公開は行わず、管理者以外の作成者には既存のUUID指定を残しています。プロフィールRLS、参加追加の作成者制限、取消RPC、資料・画像・共有参照の認可は変更しません。非参加管理者への資料閲覧権限も追加しません。schema/migration、本番会員の変更は不要です。

追加中は選択・追加・取消を無効にし、同期ロックで同時連打を抑止します。複数追加は順次処理し、成功済みだけ選択を外します。途中失敗は未完了選択を保持し、原因と再試行方法を表示します。通信応答だけ失われた場合も、既存の複合主キーに対するINSERT ON CONFLICT DO NOTHINGで再送を安全に扱います。UPDATE権限は追加しません。demo adapterも同じ組合せの重複を作りません。

参加取消は本人以外に既存RPCを実行し、処理中・完了・失敗を表示します。失敗時は再試行でき、回の資料閲覧権限が取り消されることを説明します。元資料・本文・画像・共有参照・会員は削除しません。

## 検証

320/375/1440pxのChrome viewportで、変更前のUUID入力と改善後の実画面を操作・画像確認。名前検索、長い名前の折返し、複数追加、検索後の選択保持、既参加/停止/未承認の無効表示、空結果、同tick連打、取消、横溢れなしを確認しました。画像は公開履歴へ追加しません。

`tests/practice-members.spec.ts` はdemo版と公開用ビルドで共用します。公開用ビルドではAuth/RESTをブラウザ内fixtureへ隔離し、commit後の応答喪失と再試行、参加済み重複防止も検証します。`practice-member-errors.spec.ts` は一覧取得失敗と再取得、部分成功後の再試行、取消失敗、一覧取得後の会員停止と選択解除、親formでのEnter/IME誤送信抑止、非管理者のUUID経路と一覧非取得を検証します。`supabase/tests/practice-member-add.test.sql` は隔離CIで非管理者作成者の既存許可、非作成者拒否、重複無視、取消を確認します。既存の参照共有・Storage/RLS回帰も同じCIで実行します。

型・lint・architecture・unit・build・cloud設定・Pages build検査は成功。公開用distはenv/source map/画像/秘密パターン非同梱を検査します。本番への実会員追加・取消、本人Google往復、物理スマホ/OS IMEは行いません。管理者の追加時には会員一覧を再確認しますが、確認とINSERTの間も含め既存DB/RLSが最終境界です。従来のDB参加INSERTは対象会員のactive状態を強制する制約を持たず、追加しても停止/未承認本人は資料へアクセスできません。このPRで既存権限を変更していません。既発行signed URLの期限内残存と既取得内容は従来の制限です。

公開先は[既存無料Pages](https://pokeca-note.pages.dev/)、実装PRは[PR #8](https://github.com/yoshin04/pokeca-note/pull/8)です。初回配信 `b7d74681b90f33a27319ac95710fa6e13979360e` / [48d1bf67](https://48d1bf67.pokeca-note.pages.dev) で本番ブラウザ13件（操作3・明示保存共有3・Auth/状態表示7）成功。Auth/REST/Storageはfixtureであり実会員データは変更していません。最終点検で一覧後停止の選択解除と旧mobile取消試験の新UI適合を追加しました。


## mainへのmergeと本番配信（2026-12-21）

本人依頼によりPR #8をmainへmergeし、`64bd42f6df5eb826ee5a07a1de56c3fb39cd79e3` のsource/隔離DB CI成功後、同じ完全SHAから既存PagesのProduction/mainへ配信しました。[固定deployment 64152946](https://64152946.pokeca-note.pages.dev)、[main CI](https://github.com/yoshin04/pokeca-note/actions/runs/50733948944)、[配信検証・rollback](production-deployment.md)を参照してください。文書PR #7は未mergeです。

公開後の320/375/1440px picker操作を含む13 browser試験、公開HTML/JS/CSSのbyte一致、headers/callback、匿名テーブル15/Storage 2bucketの非公開を確認しました。Auth/REST/Storageはfixtureへ隔離し、本番会員は変更していません。実Google往復・物理スマホ/OS IME・実会員追加取消は未検証です。
