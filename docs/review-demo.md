# スマホで試す架空データ専用デモ

操作確認用URLは https://demo-review-21.pokeca-note.pages.dev です。既存のcloud接続preview-21とは別aliasで、画面に「操作確認用デモ：本番には接続しません」と常時表示します。会員・座学・コメント・練習はすべて架空です。ログイン処理は行わず、保存・返信・既読・座学の確認・参加予定・参加リンクはその端末のブラウザ内だけで動きます。実際の資料や個人情報は入力しないでください。

「すべての座学を見る」から架空の自分の座学を開くと、本文選択から引用コメント、既存highlightから会話、返信、解決・再開を試せます。スマホでは下部シートです。プロフィールメニューのお知らせには架空の未読があり、他人の架空の座学で「確認しました」の操作を試せます。「架空の参加リンクを開く」から明示参加と使用／対面デッキ予定を操作できます。画面の「架空データを初期状態に戻す」でこのデモのブラウザ内入力を初期化できます。

専用buildはenvファイルとambientのVITE設定を除外し、Supabase endpoint/keyを注入しません。CSPのconnect-srcはnoneで、外部カタログも停止します。静的ファイル以外の本番通信はありません。画像カタログ等のネットワーク依存機能は制限されます。このデモで実Google認証や実RLSを検証したとは扱いません。権限は隔離CIの実DB/REST試験で検証します。

## 配信と検証

公開Gitのfeature branchで `npm run build:demo-pages` を実行し、監査済みdist-demoだけを `npx wrangler@4.176.0 pages deploy dist-demo --project-name pokeca-note --branch demo-review-21 --commit-hash <完全SHA>` で配信します。mainやproductionを指定しません。通常のproduction CLI・cloud build・distは変更しません。

`npm run test:demo-build`でcloud envとambient設定が入らないこと、架空seedとCSPを確認します。`POKECA_REVIEW_DEMO_URL=https://demo-review-21.pokeca-note.pages.dev npx playwright test tests/review-demo.spec.ts --workers=1`で320/375/430/1440pxの投稿・既読・明示参加・予定提出と外部requestがないことを確認します。

物理端末の長押し、OSキーボード、本人Google、実支援技術の検証は未実施です。PCブラウザでのviewport試験と区別します。

## cloud previewの制限と実認証の追加判断

preview-18〜23はcloud接続用assetです。PR20/21の新schemaは本人承認後に本番へ適用済みですが、既存Auth allowlistにはpreview exact callbackがないため、本人が実認証・実保存を完了できる確認用URLとしては案内しません。fixtureによる公開asset操作試験と、隔離CIの実DB/REST試験の用途です。previewのためにproduction Site URLやcallbackを変更して迂回しません。通常の本番ログイン先は https://pokeca-note.pages.dev です。適用監査は[本番反映記録](production-deployment.md#pr1823の本番反映2026-12-25)を参照してください。

実Google認証と実保存を試す場合は、専用staging backendの指定が必要です。既存の隔離stagingを使うなら、その環境だけにmigration・Google provider・完全一致callbackと専用テスト会員を設定します。新しいstagingを作る場合は、作成先・費用の許容・Google provider設定を先に決める必要があります。デモだけならその追加設定や本番への変更は不要です。

rollbackはdemo-review-21の直前の静的配信へ戻すか、このaliasのデモを停止します。データはブラウザ内だけで、本番DBのrollbackはありません。
