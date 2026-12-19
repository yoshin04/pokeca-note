# HTTPS 公開記録

確認日：2026-12-20。

- スマホ/PC共通URL：**https://pokeca-note.pages.dev/#/studies**
- Cloudflare Pages project：`pokeca-note`。静的 Direct Upload、production branch 表示は`main`。
- 配信commit：`7579ef4922589065c07763d7ecf81df74f202f1b`（CI SUCCESS確認後配信）。main `66e4200`にPR #3のcallback修正、公開ポケモンadapter、メガ進化/Enter操作修正を加えたもの。PR #3は未mergeで、本番指定とmain mergeを区別します。
- 確認済みdeployment：`ef4e3f6a-c9c8-455c-a6e5-83a44cd9138e`、[固定deployment URL](https://ef4e3f6a.pokeca-note.pages.dev)。通常利用は上の安定した本番URLを使います。

## 設定と公開範囲

Cloudflareの本人OAuthログイン後、利用可能accountが1つ、既存Pages projectが0件であることを確認し、このアプリ専用のprojectを作成しました。Wrangler 4.176.0は新規Pages作成をWorkersへ委譲したため、CLIが案内する`pages project create ... --force`で従来Pagesへ直接作成しました。これは初回作成時のみで、以後のdeployに`--force`は不要です。Workers/Functions/R2、課金変更、ドメイン購入は行っていません。

`npm run build:pages`で既存SupabaseのHTTPS URLとpublishable keyだけを組み込みました。出力はHTML/JS/CSSと配信設定の5ファイルです。Google secret、service_role、管理token、DB password、私的IP、実会員/資料、env、source map、ポケモン画像/catalog/cacheは同梱しません。公開画像修正では外部配信元からの日本語名検索/画像表示を提供し、通信失敗時だけ名前/文字へfallbackします。[公開ポケモンadapter](public-pokemon.md)を参照してください。

Supabaseは既存`pokeca`とpublic接続先の一致を確認し、現在設定との差分を確認して以下の2項目だけを適用しました。

```text
Site URL: https://pokeca-note.pages.dev
Additional redirect URLs:
  https://pokeca-note.pages.dev/auth/callback
  http://127.0.0.1:5186/auth/callback
```

既存PC用callbackを保持し、preview wildcardは追加していません。CLIの再diffで更新差分0、今回宣言しなかったGoogle provider等11項目の値が変わらないことを確認しました。Google secretは送信/更新せず、DB・会員・役割・RLS・private Storageも変更していません。

Google Cloud側の既存OAuth clientは変更していません。Supabaseへの実際のGoogle開始リクエストはGoogleへ302を返し、Googleに渡すredirect URIが既存の`https://<既存Supabase ref>.supabase.co/auth/v1/callback`であることを確認しました。アプリの`https://pokeca-note.pages.dev/auth/callback`はSupabase側の戻り先です。Google側で追加設定が必要な場合のJavaScript生成元は`https://pokeca-note.pages.dev`で、app callbackをGoogleのredirect URIへ登録するものではありません。Google同意・テストユーザー条件・実アカウントの往復は本人確認が残ります。

## 公開環境での検証

- 本番HTML/JS/CSSは監査済みdistとbyte単位で一致。HTTPS、HTML/assetのcontent-type、CSP、nosniff、frame拒否、Referrer-Policy、HTML/callbackのno-storeを確認。
- `/auth/callback?error=access_denied`はLocationを伴わないHTTP200。初回配信で`/index.html`へのrewriteがCloudflareのcanonical 308を起こす問題を検出し、標準SPA fallbackへ修正済み。callbackのパス/クエリをアプリに保持し、処理後にアプリが消去します。
- private/source/cacheのパスへアクセスしてもSPAの公開HTMLのみを返し、env・ソース・catalogを返さないことを確認。SPAのHTTP200を秘密ファイルの存在とは扱いません。
- 公開キーだけで13テーブルとStorageのbucket/画像一覧を確認し、すべて空または拒否。実ユーザーのデータは列挙していません。
- 本番URLに対するbrowser試験7件が成功。375px/1440pxの表示とassets、secure context/WebCrypto、S256と正確なapp callback、招待token保持とURL除去、callbackキャンセル処理を確認。承認待ち/停止/管理者/一般の4ケースは架空Auth/RESTをmockした表示/ログアウト検証です。
- Orcaでも実HTTPS URLのPC/393px画面を目視。型/lint/unit28、依存境界、隔離build試験、公開sourceとdist監査を実施。従来のローカル/LANサーバーは維持しました。

## 公開ポケモン修正の検証（2026-12-20）

- 本番URLと監査済みdistのHTML/JS/CSSがbyte単位で一致。実際のCSPが固定revisionのCSVと画像directoryを許可することを確認。
- 本番に対するbrowser試験9件成功（認証/callback回帰7、画像機能2）。375px/1440pxで外部の実CSV/PNG、日本語/ひらがな検索、メイン/サブ保存再編集、一覧2枠、片側画像失敗、cache、CSP違反なし、認証情報/referrer非送信を検証。Auth/RESTの保存は架空fixtureであり本人データは変更していません。
- 別途ローカルSupabaseの実DB回帰2件成功（375px/1440px）。保存再編集、入れ替え、座学の使用/相手デッキへの2枠保存と一覧表示をfixture会員で確認。任意LAN cacheが未準備の初回試験は失敗したため、試験専用の公開画像取得を追加して再実行しました。
- 本番で撮影したPC/SPの選択dialog・一覧・画像失敗スクリーンショットを目視。画像ファイルはignoredで公開資料へ同梱していません。取得元/権利/外部通信/cacheは[公開画像の説明](public-pokemon.md)に記載。

## メガ進化・Enter修正の公開検証（2026-12-20）

CI SUCCESS/CLEANの`7579ef4`を同じPagesへ配信しました。供給元のspeciesだけを取得していた欠落を修正し、固定revisionの4 CSVから97件のmega varietyを追加しました。97件すべての対応PNGが供給元に存在し、X/Y、性別/姿、新しいメガも識別できることを確認しました。収録外のものを推測追加せず、収録範囲の説明は[メガ進化の記録](public-pokemon.md#メガ進化とenterの修正2026-12-20)へ記載しています。

修正前の公開URLで検索欄Enterによる親form保存を再現し、検索欄Enterで先頭候補を選ぶ処理とともに修正しました。本番URLの375px/1440pxで通常/メガ日本語・ひらがな検索、X/Y実画像・保存再編集、新メガ実画像、Enter・IME composition/229、取消・失敗fallback・4 CSVのcache・CSP違反なしを確認しました。Auth/callback回帰を含む本番browser試験9件が成功し、PC/SPの実スクリーンショットを目視しました。

ローカル実DBではメガX/Yのvariety IDと日本語名の保存・再編集、新メガへの主だけの変更/サブ維持が375px/1440pxの2件で成功しました。既存selection dialog回帰8件、unit28件、型/lint/依存境界/隔離build/source/dist監査も成功しています。公開HTML/JS/CSSはdistと一致し、本人データ・認証設定・権限・Storageは変更していません。追加のPR #3は未mergeです。OSの実IME/モバイル完了キーそのものは実機未検証と区別します。

## 本人の確認と制限

スマホで本番URLを開き「Googleでログイン」し、開始から戻り先まで同じブラウザを使ってください。途中でcallback URLを他ブラウザへコピーするとPKCEを完了できません。既存承認済みアカウントは従来の権限、未承認者は承認/招待待ちです。

実スマホ本体/OS keyboard、実Google同意から戻る一連の操作、実会員による公開環境の資料操作は未検証です。自動試験のmockやローカルメール経由PKCEと区別します。外部画像源への依存と権利上の留意点、signed URLの残存時間、約955KBのJSサイズ警告は継続します。

## 再配信と rollback

[公開手順](cloudflare-pages.md)の空値env/公開build/監査を使い、対象project名と配信commitを明示してdeployします。Git mainへのmergeとPagesのproduction指定は別です。この公開設定修正の追加PRは自動mergeしません。

Cloudflare Dashboard → Workers & Pages → `pokeca-note` → Deploymentsで、直前の公開画像正常版`a70e69bb-32cf-4dc8-8ebb-2a9cb7ed33d4`（source `0577805`）へRollbackできます。その版ではメガが候補に出ず、検索欄Enterの旧挙動に戻ります。既存のメガ保存データを削除する必要はなく、画像URLの数値ID契約は共通です。初回の`9f090626`はcallback rewriteに問題があったため戻し先に選びません。deployment保持期限を過ぎたら、配信commitをcheckoutして同じ公開envで再ビルド/監査して配信します。DB/RLS/会員のrollbackは不要です。以前のSite URL/allowlistはPC callbackだけでしたが、本番公開の継続中は現在の限定allowlistを保持します。
