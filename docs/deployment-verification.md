# 公開準備の検証記録

配信運用は[現行手順](cloudflare-pages.md)を優先します。未mergeはpreview専用、本番はCI成功済みmainのみです。以下の配信・承認状況は各検証時点の履歴です。

確認日：2026-12-19。初期実装を統合した main を基点に、公開用ビルド・ヘッダー/アカウント・SP入力を検証しました。

- TypeScript、ESLint、unit 24件、依存境界2件と50 production modulesの循環検査、cloud env検査が成功。
- 公開ビルドの隔離試験1件が成功。別の `.env.production`、継承した `VITE_*`、public内のファイルを仕込んだ一時ディレクトリで、指定public接続値以外とpublicコピー・source mapを出力しないことを検証。
- `build:pages` の成果物はHTML/JS/CSSと`_headers`/`_redirects`の5ファイルのみ。画像、catalog、env、dump、source mapなし。端末上のGoogle client/secretの実値2件とも成果物に存在しないことを値を表示せず確認。
- 既存クラウドへの公開キーだけのread-only確認で、13テーブル、Storage bucket一覧、study-images一覧はいずれも空。Google providerは有効。実ユーザーの資料や会員を列挙・変更していません。
- ローカル実Supabaseのブラウザ回帰は12件成功、画像素材2件と明示LAN origin依存1件はskip。資料保存・共有・画像upload・レビュー・承認・招待・失効・停止・ローカル受信箱経由の実PKCE交換・ログアウトを含みます。実Google往復ではありません。
- 本番ビルドのlocalhost previewでは7件成功。375px/1440pxの未認証画面とassets、Google開始のS256/正確なapp callback/招待保持/callback errorを確認。管理者/一般/承認待ち/停止のアカウント表示とログアウト4件はAuth/RESTを架空fixtureでmockしたUI試験です。
- 初回のデモSP/PC回帰6件が成功。320/360/375/390/430/1440pxで一覧・条件・座学入力/保存・長い選択値・練習・環境・管理・種類を確認。続く実機指摘で、閉じた欄だけでなく展開候補も[選択dialog](selection-dialog.md)へ変更しました。現在は候補行自体も56px/17px以上で、長い名称は候補行と現在値の両方で折り返します。

再実行は `npm run test:pages-build`、`POKECA_UI_URL=http://127.0.0.1:5190 npx playwright test tests/pages-ui.spec.ts`、`POKECA_PAGES_URL=http://127.0.0.1:5191 npx playwright test tests/pages-auth.spec.ts`。UI用デモと公開ビルドpreviewは各ポートへ別途起動します。変更前証拠を再取得するときだけ `POKECA_BEFORE_URL` にmain相当のデモoriginを指定します。追加2試験ファイルは明示URLがない通常実行ではskipし、実クラウドAuthや会員を作成することはありません。

## 公開前時点の残る確認（現在は下記の公開記録を参照）

Cloudflareの本人ログインが未完了のため、アカウント/既存project確認、新規専用Pages project作成、HTTPS deployと本番URL確定は未実施です。公開URLがないためSupabase Site URL/allowlistはまだ変更していません。公開環境のCSP/HTTP headers/asset配信とcallback、スマホ本体・OS選択画面・実Google同意は未検証です。JSは約952KBでサイズ警告が残ります。

ログイン後は[公開手順](cloudflare-pages.md)に従ってアカウントを確認し、専用Pagesへ監査済みcommitをdeploy、限定callback設定、HTTPS上の同じ検証を行います。mainへのmergeは本人承認待ちです。

## 展開候補UIの追加確認

通常の単一選択はスマホ下部シート/PC中央dialogへ統一しました。展開候補8ケース（320/375/393/430pxとPC、短viewport、検索/scroll、取消/背景/Escape、矢印/Enter、focus trap/復帰、必須2項目、disabled/エラー、制御値とdefault/reset、保存再編集、未保存guard）が成功しました。各幅の形式・長名デッキ検索・環境・役割・ポケモン候補の展開スクリーンショットと、PCの形式/ポケモンを目視確認しています。

既存の種類2・専用画面/履歴7・本文/共有/予定4・全幅UI6・ローカル実DB12・本番preview認証7も成功、素材/LAN条件4ケースはskipです。新しいbrowser操作はデモとローカルfixtureであり、実Google同意と実機OS keyboardを確認済みとはしません。公開用ビルドは引き続き5テキスト成果物のみで画像・env・source mapなし、型/lint/unit24・依存境界・env隔離build試験も成功しています。

## HTTPS公開後の確認

https://pokeca-note.pages.dev/ へ公開し、callback配信設定の修正後に本番browser7件、HTML/assets/headers一致、匿名13テーブル/Storage空応答、実Google開始302を確認しました。配信commit、Supabaseの変更2項目と保持したPC callback、rollback対象、実同意/実機の未検証範囲は[公開記録](production-deployment.md)へ記載しています。
