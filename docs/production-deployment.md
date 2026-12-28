# HTTPS 公開記録

現行運用（2026-12-25）：未mergeはpreview専用、本番はmainの同一完全SHAで両CI成功後に `npm run deploy:production` を使用します。[現行手順](cloudflare-pages.md)を優先します。以下の「現在」「未merge」「別途承認」は各記録時点の履歴であり、現行の配信状態や手順を表しません。最新の実配信SHA・deployment ID・回帰結果は実施報告で確認します。

## 過去の配信記録（2026-12-21時点）


- スマホ/PC共通URL：**https://pokeca-note.pages.dev/#/studies**
- Cloudflare Pages project：`pokeca-note`。既存無料の静的Direct Upload、環境`Production`、branch `main`。
- merge/配信source：`64bd42f6df5eb826ee5a07a1de56c3fb39cd79e3`。本人の明示依頼により[PR #8](https://github.com/yoshin04/pokeca-note/pull/8)のhead `017b48ea5bdfe611fb5001299004a44be30bd3fc`を固定してmergeしました。[文書PR #7](https://github.com/yoshin04/pokeca-note/pull/7)は未mergeのままです。
- mainの[CI run 50733948944](https://github.com/yoshin04/pokeca-note/actions/runs/50733948944)はsource・隔離DB/RLS/Storageの両job成功。完了を確認してから、この完全SHAのcleanな作業ツリーで作成したcloud専用監査済みbuildを配信しました。
- deployment：`64152946-4e44-437c-b161-c72ea6fb6d30`、[固定URL](https://64152946.pokeca-note.pages.dev)。通常利用は上の安定URLを使います。文書だけの後続commit/PRは配信sourceに含みません。

## 練習参加者追加のmain配信と検証

管理者で練習詳細から会員名を検索し、複数選択後に「選択したN人を追加する」で確定できます。既参加・未承認・停止を区別し、追加・取消の処理中/完了/失敗と再試行を表示します。アプリへの招待・承認とは別で、非管理者作成者の既存UUID経路とRLSは維持します。[操作・認可境界](practice-members.md)を参照してください。

main CIでは型・lint・依存境界・37 unit・build・公開監査・Pages設定隔離、操作/障害/参照共有/保存のbrowser13件が成功しました。隔離DBは12ファイル228 pgTAP、参照共有/会員/Auth/REST/Storage統合とSupabase browser17件が成功。独立準備が必要な画像資材2件と実LAN1件は既存どおりskipです。失効session試験は非同期削除を10秒上限で待ち、その後に最終ログイン/非公開UIを検証します。削除されなければ失敗する条件を維持しています。

本番HTML/JS/CSSは監査済みdistとbyte単位で一致。CSP、nosniff、frame拒否、Referrer-Policy、root/callbackの200/no-store、assetsのimmutableを確認しました。匿名の15テーブルとprivate Storage 2bucketの一覧は空または拒否され、業務データは公開されません。schema/migration/Auth設定/実会員/本文/画像/共有参照は変更せず、Docker操作・データ削除・課金変更も行っていません。

本番browser13件も成功。320/375/1440pxで名前検索・複数追加・既参加/停止/未承認・空結果・応答喪失後の再試行・連打・取消・折返し/横溢れを確認し、画面を撮影して実見しました。保存画像/共有/編集/取消とAuth/callback/会員状態の回帰を含みます。Auth/REST/Storageはブラウザ内fixtureで、本番実会員データを変更していません。画像や環境値・secret/private情報は公開差分に追加しません。

本人Google同意の往復、物理スマホとOS IME、本番実会員の追加/取消は未検証です。約978KBのJS chunk警告、既発行signed URLの期限内残存、既取得内容の端末cacheは従来の制限です。

## 今回のrollback

直前の正常Productionは `1d2f6c38-a5f0-4d9f-bf80-4089cc85b383`（[固定URL](https://1d2f6c38.pokeca-note.pages.dev)、source `5ecfa00097717eb496bc5e89ddeaee95c6869127`）。今回mainと製品コードは同じで、Gitのmerge/試験待機修正と配信sourceの対応のみ異なります。

参加者picker以前のmainへ戻す必要があれば、保持中の `688d45a7-35b2-447a-9f22-1327b513290c`（[固定URL](https://688d45a7.pokeca-note.pages.dev)、source `c27490bc4befee12157172e5cd4847fc99da2a08`）が候補です。Cloudflare Dashboardの対象project → Deploymentsから、対象を照合してRollbackします。今回はschema変更がなく、DB/Storage/会員/資料/共有参照を巻き戻したり削除したりする必要はありません。保持期間外なら対象sourceを同じ公開手順で再build/監査して配信します。

## 初回公開時の設定と公開範囲

Cloudflareの本人OAuthログイン後、利用可能accountが1つ、既存Pages projectが0件であることを確認し、このアプリ専用のprojectを作成しました。Wrangler 4.176.0は新規Pages作成をWorkersへ委譲したため、CLIが案内する`pages project create ... --force`で従来Pagesへ直接作成しました。これは初回作成時のみで、以後のdeployに`--force`は不要です。Workers/Functions/R2、課金変更、ドメイン購入は行っていません。

`npm run build:pages`で既存SupabaseのHTTPS URLとpublishable keyだけを組み込みました。出力はHTML/JS/CSSと配信設定の5ファイルです。Google secret、service_role、管理token、DB password、私的IP、実会員/資料、env、source map、ポケモン画像/catalog/cacheは同梱しません。公開画像修正では外部配信元からの日本語名検索/画像表示を提供し、通信失敗時だけ名前/文字へfallbackします。[公開ポケモンadapter](public-pokemon.md)を参照してください。

Supabaseは既存`pokeca`とpublic接続先の一致を確認し、現在設定との差分を確認して以下の2項目だけを適用しました。

```text
Site URL: https://pokeca-note.pages.dev
Additional redirect URLs:
  https://pokeca-note.pages.dev/auth/callback
  http://127.0.0.1:5186/auth/callback
```

既存PC用callbackを保持し、preview wildcardは追加していません。CLIの再diffで更新差分0、今回宣言しなかったGoogle provider等11項目の値が変わらないことを確認しました。初回公開時はGoogle secret、DB・会員・役割・RLS・private Storageを変更していません。今回のデッキ種類の追加schemaとH環境初期設定は下記の別作業として記録します。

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

ローカル実DBではメガX/Yのvariety IDと日本語名の保存・再編集、新メガへの主だけの変更/サブ維持が375px/1440pxの2件で成功しました。既存selection dialog回帰8件、unit28件、型/lint/依存境界/隔離build/source/dist監査も成功しています。公開HTML/JS/CSSはdistと一致し、本人データ・認証設定・権限・Storageは変更していません。PR #3は現在mainへmerge済みです。OSの実IME/モバイル完了キーそのものは実機未検証と区別します。

## レギュレーション登録とメガ候補の再修正（2026-12-20）

配信sourceは上記 `8dbef4c`、公開assetは `index-CYn99cj0.js` / `index-dpfTzyUs.css` です。HTML/JS/CSSの各byteがローカルの監査済みdistと完全一致し、本番のno-store、4CSVのCSP許可、callbackの200/path保持を確認しました。静的5ファイルのみを既存PagesへDirect Uploadし、プラン・課金・独自domain・Workers/Functions/R2・Google/Auth設定は変更していません。

デッキ種類は既存環境IDを参照し、名称と形式・有効マークを登録編集/一覧/座学詳細に表示します。新規は現行が初期値で本人が変更できます。Hは本人指定の有効HIJ・最新Jの意味を維持し、未登録環境を推測生成しません。選択肢は既存の環境設定で管理します。旧座学descriptor/legacyリンクは保存時の環境だけを使い、現行を推測補完しません。

クラウドの対象refと既存pokecaの一致・schema・履歴を監査し、環境0件/現行未設定を確認してから、承認範囲のH環境1件と現行pointerを追加しました。私的に固定した17件の未設定だけをtransactionでHへ移行し、後発の集合外1件は未設定を保持しました。再実行後も環境1件・対象17件割当・対象外1件未設定を確認しています。全座学（固定共有含む）と旧deckの前後digestが一致し、会員/RLS/Storageは変更していません。運用ID集合とrollback記録は公開していません。[schema/データ移行の分離・衝突時停止・rollback](deck-type-regulation.md)を参照してください。

メガについては、一般語「メガシンカ/メガ進化」、通常名、かな/カナ、末尾exを検索でき、簡易12候補の先を全候補dialogで表示します。公開cacheはschema 3で自動更新し、旧species-only cacheや不完全な旧mega cacheを残した利用者にも手動削除を要求しません。供給元の97 mega varietyは97 distinct IDで、全97 PNGの存在も再確認しました。本人端末に残っていたcache自体は未取得で、今回確認した不足と再現条件を[メガ修正記録](public-pokemon.md#メガ候補の発見継続ユーザーcacheの修正)で区別します。

実施結果：

- unit32件、型/lint/依存境界、標準build、公開build設定隔離、source165ファイル/dist監査が成功。
- ローカルDB131条件、運用backfill10条件、schema lintが成功。クラウドの匿名資料/種類/会員/練習の読取は拒否または空、匿名編集RPCは拒否。
- デモのSP/PC登録編集・座学選択と選択dialog10件、ローカル実DBのレギュ/メガ保存再編集4件が成功。
- 本番URLの375px/1440pxで実外部CSV/PNGを使い、通常名からメガX/Y、一般語alias、全99候補と後方のメガセグレイブ、保存再編集、レギュ初期値の保存と有効HIJ表示、Enter/IME、取消、cache更新・再利用、画像失敗fallbackを確認。Auth/callback/会員表示を含む9試験が成功し、CSP違反は0件。
- Auth/RESTは架空fixtureへ隔離し、外部CSV/PNGは実配信です。本人資料の保存や実Google同意、スマホ本体/OS IMEを実施した試験ではありません。SP/PCの実スクリーンショットを目視し、画像を公開差分へ同梱していません。

## 本人の確認と制限

スマホで本番URLを開き「Googleでログイン」し、開始から戻り先まで同じブラウザを使ってください。途中でcallback URLを他ブラウザへコピーするとPKCEを完了できません。既存承認済みアカウントは従来の権限、未承認者は承認/招待待ちです。

実スマホ本体/OS keyboard、実Google同意から戻る一連の操作、実会員による公開環境の資料操作は未検証です。自動試験のmockやローカルメール経由PKCEと区別します。外部画像源への依存と権利上の留意点、signed URLの残存時間、約955KBのJSサイズ警告は継続します。

## 過去配信の再配信と rollback

[公開手順](cloudflare-pages.md)の空値env/公開build/監査を使い、対象project名と配信commitを明示してdeployします。Git mainへのmergeとPagesのproduction指定は別です。この公開設定修正の追加PRは自動mergeしません。

Cloudflare Dashboard → Workers & Pages → `pokeca-note` → Deploymentsで、直前のproduction `ef4e3f6a-c9c8-455c-a6e5-83a44cd9138e`（source `7579ef4922589065c07763d7ecf81df74f202f1b`）へRollbackできます。その版はメガ97件とEnter修正を含みますが、今回の一般語検索・全候補導線・cache schema 3・レギュレーション入力は含みません。初回の`9f090626`はcallback rewriteに問題があったため戻し先に選びません。

DBの追加列と設定は残せます。旧クライアントの環境省略INSERTは現行初期値、環境を省略した編集RPCは保存済み値を維持します。登録済みメガのID契約も共通です。Pages rollbackでDB/会員/RLS/Authを巻き戻しません。DB変更自体を戻す場合は、[私的移行記録を用いた限定rollback](deck-type-regulation.md#rollback)を再監査し、新規登録や本人の後続編集を巻き戻さないでください。保持期間が過ぎたdeploymentは記録したsourceを再ビルド/監査して再配信します。

## 明示保存・保存前画像の修正配信（2026-12-20）

配信ソースは `2405dcf0b57ad25ce9e0c0e4cf35f395224345fa`、静的Pages projectと本番URLは既存のものです。PR #4のレギュレーション・メガ検索を維持し、[PR #5](https://github.com/yoshin04/pokeca-note/pull/5)でEnter/IMEの誤保存、連打・応答喪失後の重複、保存前画像、端末内下書き、処理状態を修正しました。新規のWorkers/Functions/R2や課金変更はありません。Git mainは `109ca938ce96e7f616c209a146bf3b5ff9b59aa6` のままです。

型・lint・unit34件・依存境界・公開監査・build・追加5件のブラウザ試験を含むGitHub CI成功と、作業ツリーがcleanであることを確認してDirect Uploadしました。配信されたHTML/JS/CSSは監査済みdistとbyte単位で一致しました。CSP、nosniff、frame拒否、callbackの200応答とno-storeも確認しています。

本番 `https://pokeca-note.pages.dev/` では12件のブラウザ試験が成功しました。実公開の静的assetを使用し、320/375/1440pxで入力Enter、本文改行、保存前画像プレビュー、同tick連打、明示保存、同じ資料の再編集を確認しています。認証・DB・Storageはブラウザ内fixtureであり、本人の資料を試験用に作成・変更していません。375/1440pxの外部CSV/PNGを使うメガ検索、Auth/callback、会員状態の回帰も含みます。

実クラウドは匿名の14テーブル、作成/編集RPC、2つのStorage一覧、Google provider状態の19条件を確認し、業務データの漏出を認めませんでした。編集RPCの匿名呼出しは既存互換の`forbidden`として拒否されます。ローカル実DBでは153 assertionsと17件のブラウザ回帰に加え、作成応答喪失・画像失敗・700ms遅延・連打・保存応答喪失・再試行・応答待ちの離脱を検証しています。IMEはブラウザcomposition/229とIME APIによる確認であり、実機OSキーボードと本人Google操作は未実施です。

追加migration `202612200002` は既存の明示対象へrollbackリハーサル後に適用しました。既存の座学（固定版含む）・構築・デッキ種類・プロフィールの内容はtransaction内で比較し不変でした。重複資料の削除・統合、会員承認、Auth設定変更は行っていません。初期保存の本人専用空行、未完了画像の非公開記録、要求ID、回収と端末下書きの制限は[入力と明示保存](explicit-save.md)を参照してください。

直前の正常deploymentは `77580aad-f28a-4271-ba47-a0d1e87f9138`（[固定URL](https://77580aad.pokeca-note.pages.dev)、ソース `8dbef4caf56a49678c579eb2f1ab1d0152e09f20`）です。緊急時はその静的配信へ戻せます。追加DB列・準備記録は残せ、旧INSERTと3引数編集RPCは互換です。Pages rollbackで既存本文・RLS・会員・Storageを一括巻戻ししません。

## 原本参照共有の配信（2026-12-21）

配信sourceは `5541138841164742a97976656241dc3d9cbbdfdb`、本番は[既存Pages](https://pokeca-note.pages.dev/)、固定deploymentは[850bc0e7](https://850bc0e7.pokeca-note.pages.dev)。[PR #6](https://github.com/yoshin04/pokeca-note/pull/6)は未mergeのPR #5上に積み、#4のレギュレーション/メガと#5の明示保存/保存前画像を保持した。mainへmergeしていない。

新規練習共有は原本と練習回のunique関連だけを作り、本文・画像を複製しない。原本の最新保存内容を参加者が読み、レビューは回ごとのgrant/参加を必要とする。原本編集は所有者のみ。共有解除は元を残し、元削除は影響共有先をDBで再照合してDB削除・回収記録を先行する。画像回収失敗は一覧から再試行できる。原本IDの証拠がない旧固定版と既存重複は一切統合/削除しない。[運用・旧版・権限・rollback](reference-sharing.md)、[ADR 0004](adr/0004-reference-practice-sharing.md)を参照。

[配信source CI](https://github.com/yoshin04/pokeca-note/actions/runs/50709270529)は成功。unit37件、型/lint/依存境界/build/source監査/設定隔離、DB11ファイル220 assertions、Auth/REST/Storageの12並列共有・解除・参加取消・旧コピー/会員/session統合、実DB browser17件が成功した。環境依存のローカル画像資材2件と実LAN1件はskip。追加デモ導線2件/既存mobile4件/明示保存5件、監査済み公開buildの画像保存→共有→原本更新→解除3viewportと実メガ/CSV/PNG2件も確認した。

cloudは既存の明示対象pokecaをref・プロジェクト名・schema履歴で照合し、rollbackリハーサル後に追加migration `202612210001` をtransactionで適用。既存9業務テーブルとStorage metadataの前後fingerprintが一致し、既存座学（旧固定版含む）/画像/重複/レビュー/会員は不変。Auth設定/課金/会員承認を変更せず、本人データへ試験用の共有を作成していない。適用後のschema/RLS/Storage/review14条件も成功。

既存Pagesへ静的5ファイルだけをDirect Uploadし、公開HTML/JS/CSSはdistとbyte一致。CSP・nosniff・callbackの200/no-storeを確認。本番12 browser試験が成功し、SP/PC画面を撮影して実見した。Auth/REST/Storageは架空fixture、外部CSV/PNGは実配信であり、実会員の資料操作と区別する。実クラウド匿名23条件は空または拒否。実スマホ/OS IME/本人Google同意は未検証。signed URLの期限内残存と約973KB chunk警告は継続する。

直前の正常配信は[固定URL c680856a](https://c680856a.pokeca-note.pages.dev)、source `2405dcf0b57ad25ce9e0c0e4cf35f395224345fa`。保持中のproductionをPagesでRollbackでき、追加DB/grant/回別レビュー/回収記録は保持する。旧画面の新規練習コピーと画像先行削除は安全に拒否する。必要時のDB共有停止は[限定停止SQL](../supabase/operations/pause-reference-sharing.sql)で行い、資料やgrantをdropしない。

ローカルDockerは本人承認の通常再起動・quit・対象を照合したSIGTERM一回後もbackendが残り復旧不能だった。強制kill/prune/reset/他project削除はせず、pokeca専用データ整理も未実施。source/env/OAuth設定/本番鍵は保持し、local Auth/sessionを初期化していない。PC/LANの実DB利用再開はDocker復旧が必要。検証は隔離CIで完了し、cloudを試験用DBには使っていない。

## main統合後の配信（2026-12-21）

本人の「マージしてデプロイ」承認後、各PRの最新head・成功checks・未解決reviewなし・競合なし・baseを再照合し、次の順でheadを固定してmergeした。前段のmerge後に次PRのbaseをmainへ変更し、残る差分とCIを再確認した。branchは削除していない。

| PR | merge commit |
| --- | --- |
| [#4 レギュレーション・メガ](https://github.com/yoshin04/pokeca-note/pull/4) | `bddd286d28b98655a4e1fab42b04122380c6ff8a` |
| [#5 明示保存・保存前画像](https://github.com/yoshin04/pokeca-note/pull/5) | `ae539274219dfd0d063631c46b380560c34eb3b8` |
| [#6 原本参照共有](https://github.com/yoshin04/pokeca-note/pull/6) | `c27490bc4befee12157172e5cd4847fc99da2a08` |

最終main `c27490bc4befee12157172e5cd4847fc99da2a08` の[push CI](https://github.com/yoshin04/pokeca-note/actions/runs/50730015566)は両job成功。unit37件、型/lint/依存境界/build/公開source・設定隔離、明示保存と参照共有のbrowser7件、DB11ファイル220 assertions、Auth/REST/Storage統合、実DB browser17件が成功した。任意のローカル画像資材2件と実LAN1件はskip。mainのtreeはmerge前の検証済みPR #6 headとも一致した。

cleanなmainからcloud専用buildを実行し、静的5ファイルのdist監査後に既存無料PagesへDirect Uploadした。CLIへ渡した配信commitは上記の最終main全SHAで、CloudflareのProduction/mainのsource表示とも一致した。本番は[https://pokeca-note.pages.dev/](https://pokeca-note.pages.dev/)、固定deploymentは[688d45a7](https://688d45a7.pokeca-note.pages.dev)、deployment IDは `688d45a7-35b2-447a-9f22-1327b513290c`。

配信後の公開HTML/JS/CSSはmainからの監査済みdistとbyte一致した。assetは `index-0poUyu-e.js` / `index-DSHyWamR.css`。CSP・nosniff・root/callbackのno-store、`/auth/callback` の200とパス保持を確認した。本番browser12件で320/375/1440pxの画像初回保存→参照共有→同じ原本の再編集→共有解除、Auth/callback/会員表示、実CSV/PNGのメガ候補・画像・保存再編集を確認し、SP/PCの撮影画面を実見した。Auth/REST/Storageは架空fixtureへ隔離し、本人資料へ試験データを書いていない。実クラウド匿名23条件（17テーブル・4RPC・2Storage一覧）は空または拒否だった。

schemaは既存pokecaのref・プロジェクト名を再照合し、既適用migrationのchecksum/RLS/Storage/review等14条件をread-onlyで再監査した。追加適用やrollbackは不要で実施していない。既存の資料・コピー・画像・会員の削除、Auth/課金設定変更、Docker停止、PC再起動は行っていない。Functions/Workers/R2/独自domainや有料プランは追加していない。

直前の正常productionは[850bc0e7](https://850bc0e7.pokeca-note.pages.dev)、source `5541138841164742a97976656241dc3d9cbbdfdb`、deployment ID `850bc0e7-ee17-4e62-8df1-9ea76082740f`。保持されていればCloudflare PagesのDeploymentsからその静的配信へRollbackできる。DB/grant/回別レビュー/画像回収記録を巻き戻したり削除したりしない。実スマホ/OS IME/本人Google同意・実会員資料による一連の操作は未検証で、ブラウザfixtureおよび隔離DB試験と区別する。signed URLの期限内残存、既取得内容のcache、約973KBのchunk警告、既知のローカルDocker未復旧は継続する。
## 所有者削除・公開診断（2026-12-24）

[PR #10](https://github.com/yoshin04/pokeca-note/pull/10)のsource `641f3b0a28dc3be3d4d0b6cae267e83dffe1a608` を本番 [pokeca-note.pages.dev](https://pokeca-note.pages.dev/) へ反映。固定deploymentは [f011087c](https://f011087c.pokeca-note.pages.dev)、assetは `index-KfoVo2ak.js` / `index-7TvYf_Ww.css`。本番HTML/JS/CSSのbyteが監査済みbuildと一致。CIの型/lint/unit/buildおよび隔離DB/RLS/Storage両jobは成功。Git mainはmergeしていません。

通常座学と旧固定共有版の所有者削除、確認ダイアログ、端末下書き消去、恒久削除IDガードを追加しました。[仕様と試験](study-deletion.md)、[公開診断](public-security-audit.md)を参照。クラウドの既存pokecaとの一致を確認し、migrationの適用→ROLLBACK予行で資料digest・画像/会員件数・既存RPC定義の復元を確認後、`202612240001`を適用。途中のbaseline比較で資料件数変化を検出したため実適用前に停止して最新状態を取り直し、適用前後の資料digest・画像/会員件数が一致しました。実資料の削除は試験していません。

直前の正常productionは [64152946](https://64152946.pokeca-note.pages.dev)、source `64bd42f`。静的配信を戻しても削除ID墓標と回収receiptは保持してください。DB機能停止時は旧固定版削除の対象だけを狭め、既存資料や保護表をdropしません。実スマホ本体・実Google同意は未検証です。

## 文章選択レビュー（2026-12-24）

[PR #11](https://github.com/yoshin04/pokeca-note/pull/11)は#10上のstacked PRです。source `4ee51cc27ca88a267d7e19ab4a3743c97a9f4161` を [本番](https://pokeca-note.pages.dev/) へ反映し、固定deploymentは [6a36603d](https://6a36603d.pokeca-note.pages.dev)。assetは `index-D8J7N_tQ.js` / `index-C5t9qctr.css`、HTML/JS/CSSのbyteが監査済みdistと一致しました。途中の一度の配信はcommit metadataの指定に誤りがあり、同一assetを実SHA指定で再配信して上記へ訂正しています。その中間配信をrollback元として使わないでください。Git mainへのmergeはしていません。

本文選択から近傍操作・引用付き入力・取消・失敗再試行・位置保持・引用highlight/移動へ進めます。[仕様と制約](selected-text-review.md)を参照。初回投稿RPCはsecurity invokerで既存RLSを使い、匿名実行は不可、authenticatedのみexecuteであることを本番schemaのread-only確認でも検証しました。`202612240002`は既存pokeca対象との一致を確認し、適用→ROLLBACKの予行後に適用。資料/thread/commentのdigestと画像/会員件数が適用前後で一致しています。

型/lint/architecture、unit41件、全13 SQL260条件、ローカルSP/PCの削除・選択レビュー・XSS表示7件が成功。本番静的assetを使う375/1440pxの選択投稿失敗保持・再試行・引用移動・旧固定版削除・Enter抑止・削除中連打防止2件と、Auth/callback/会員状態7件の計9件も成功し、SP/PCの実スクリーンショットを目視しました。公開本人資料の作成・投稿・削除は行わず、Auth/REST/Storageはブラウザfixtureへ隔離しています。実スマホの長押しハンドル、OS IME、実Google同意、実支援技術での読み上げは未検証です。

直前の機能別rollback先は削除版 [f011087c](https://f011087c.pokeca-note.pages.dev)、source `641f3b0`。Pages rollbackでもDBの投稿済みレビュー・権限・削除保護表を維持します。選択レビュー停止時は新UIの配信を戻し、投稿記録をdropしません。無料Pagesの既存projectを使用し、課金、domain、Auth provider、既存会員の権限は変更していません。

## 削除・選択レビュー・座学辞書のmain配信（2026-12-25）

本人のマージ・デプロイ承認に基づき、PR #10 → #11 → #12を依存順にマージしました。各head/base、成功した全checks、未解決review threadなしを再確認し、head SHAを固定してmergeしました。#11/#12は前段merge後にbaseをmainへ変更してmainを取り込み、内容が従前headと一致することと、新headのCI両job成功を確認しています。未マージの文書PR #7/#9は変更・マージしていません。

| PR | merge commit |
| --- | --- |
| [#10 所有者削除・公開診断](https://github.com/yoshin04/pokeca-note/pull/10) | `25084844c142de769c36cef9b5dd3898644d1468` |
| [#11 選択文章レビュー](https://github.com/yoshin04/pokeca-note/pull/11) | `379d6cd1851d35d0cd9f462ddac0d3d994db6df3` |
| [#12 使用デッキの座学辞書](https://github.com/yoshin04/pokeca-note/pull/12) | `eef7536d39411da24ca509635fffb39c6c8db7e9` |

最終main・配信sourceは `eef7536d39411da24ca509635fffb39c6c8db7e9`。[main CI](https://github.com/yoshin04/pokeca-note/actions/runs/51615210003)の型/lint/unit/buildと隔離DB/RLS/Storageの両jobが成功しました。unit47件、辞書を含むbrowser21件、SQL13ファイル260条件、参照共有/Storage/会員HTTP統合、実DB browser17件が成功。任意の画像資材2件と実LAN1件は環境がなくskipです。

既存の無料静的Pages projectへProduction/mainとして配信しました。本番は [pokeca-note.pages.dev](https://pokeca-note.pages.dev)、固定deploymentは [23770ee0](https://23770ee0.pokeca-note.pages.dev)、deployment IDは `23770ee0-32b6-4c55-aad2-c816d3b47561` です。公開JSは `index-3o0LPrCL.js`、CSSは `index-CcaaGfZi.css`。本番と固定版のHTML/JS/CSSが監査済みdistとbyte単位で一致し、CSP・nosniff・frame拒否・cache設定、callbackの200/path/query保持とno-storeを確認しました。Pagesのproduction branch指定は `main` で、配信メタデータのcommitも上記全SHAです。

本番URLでAuth/REST/Storageを架空fixtureへ隔離し、320/375/1440pxで使用系統索引→型→相手系統、履歴、旧固定版の所有者削除、本文選択レビューの失敗再試行と引用位置保持を確認しました。Auth gate/callbackを含め公開後10件が成功しています。本番の本人資料・会員に試験の投稿・削除を行っていません。匿名の資料/デッキ種類/練習/profiles/threads/comments/参照共有と本文画像一覧でも行・物件が露出しないことを確認しました。

cloud専用buildのenv隔離、source/dist監査、取得済みreachable履歴549 blobsの秘密パターン監査（一致0）を実施しました。これはheuristic検査であり、未知の秘密が存在しない証明ではありません。クラウドDBはread-onlyで、削除・レビューmigration記録、削除表/RPC、レビューRPCのsecurity invoker、匿名RPC実行拒否を確認しました。既適用の `202612240001` / `202612240002` を再適用せず、schema/資料/画像/コメント/会員/Auth設定は変更していません。Dockerの強制停止、課金・プラン・ドメイン・Workers/Functions/R2の変更はありません。

rollback先は直前の固定deployment [7c61136c](https://7c61136c.pokeca-note.pages.dev)（ID `7c61136c-33ed-4151-aec9-2b2e0f7ed829`、source `c616e630adddda6a1a75f0ef257e0b97d221a524`）です。静的配信だけを戻し、既存DB、削除ID墓標、本文・画像・レビューを巻き戻しません。

削除PR #10はmainへマージ・配信済みで、通常座学と旧固定共有版の所有者削除を含みます。一覧からの削除UIと本文URLのブックマーク表示は後続依頼であり、今回のmain配信には含めません。実クラウド本人資料の分類分布、物理スマホ、実Google同意、任意画像資材/実LANは未検証です。


## PR18〜23の本番反映（2026-12-25）

本人の依存順merge・本番反映の承認に基づき、コメントペイン、日本語表記、明示的な「確認しました」とお知らせ、練習参加リンクと予定、短い削除確認、連続作成をPR18→19→20→21→22→23の順でmergeしました。各承認済みhead、base、両CI成功、未解決review threadなしを再照合しています。後続PRはmainへretargetし、merge-treeがレビュー済みheadのtreeと完全一致することを確認してheadを変えずにmergeしました。

| PR | 固定したhead | merge commit |
| --- | --- | --- |
| [#18](https://github.com/yoshin04/pokeca-note/pull/18) | `3e8aa51b8754073b75f51936908be87ff00755c3` | `5c37dada4e49755894a00a7ab3e740d2629a78cb` |
| [#19](https://github.com/yoshin04/pokeca-note/pull/19) | `530d3c700a92fdc95ade0e0c051c8b9acfe389fb` | `63757f17e158a5354e6fd38601c581c463cb9ba9` |
| [#20](https://github.com/yoshin04/pokeca-note/pull/20) | `14b06c4ba859b80dba5a611a007e8cbfcefbf644` | `2ca0cc9aae82eef414f186620a1e84e17edb4587` |
| [#21](https://github.com/yoshin04/pokeca-note/pull/21) | `672ce627017a2fb034ca27433feed2591b68dc40` | `e94d348ab09c53ef86c896ad6bd8d9e483906a80` |
| [#22](https://github.com/yoshin04/pokeca-note/pull/22) | `63b99ca5c6867ad20df3757cd1da0083c6ffc327` | `3b31b6cb25304f67d60a9421b9f6a5aa7698b87c` |
| [#23](https://github.com/yoshin04/pokeca-note/pull/23) | `305df335d07d68c92bb288b6b4b12052747176ed` | `7a6f08427a958a56cd66c04ed7f9b787dc461e7a` |

機能merge点mainは `7a6f08427a958a56cd66c04ed7f9b787dc461e7a` で、treeはレビュー済みPR23 headと完全一致します。[同SHAのmain push CI](https://github.com/yoshin04/pokeca-note/actions/runs/51762904124)のsource・隔離DB/RLS/Storage両jobが成功しました。この運用記録もCI成功後にmergeし、記録を含む最終mainの同SHA push CI両job成功を待ってから既存production guardで配信します。最終SHA・CI・固定配信URL・deploy IDと公開後の検証結果は、sourceへの自己参照を避けて[PR23の本番反映記録](https://github.com/yoshin04/pokeca-note/pull/23)に記録します。

### DBの適用と既存内容

公開cloud設定のrefを利用可能な既存project名 `pokeca` と照合し、migration履歴は `202612250001_personal_study_review.sql` 適用済みと確認しました。今回追加適用したのは次の2件だけです。

- `202612250002_explicit_lgtm_notifications.sql`
- `202612250003_practice_join_plans.sql`

2件とmigration履歴登録を同じtransactionで適用→ROLLBACKする予行に成功し、既存22表の内容fingerprintとpublic schema定義fingerprintが一致しました。その後、同じ2件を一つのrepeatable-read transactionで適用し、既存の会員・認証ユーザー・座学・コメント・確認状態・画像metadata等の22表の件数と非公開digestが変わらないことをtransaction内とcommit後に確認しました。通知・リンク・予定の捏造や過去データのbackfill、本人資料の試験投稿・削除は行っていません。digest・会員情報・SQL監査の生出力は公開リポジトリへ保存しません。

新表のRLS、匿名の表権限拒否、対象RPCのauthenticated限定、通知のread_at以外の更新拒否、リンク表への直接アクセス拒否と予定表への直接書込み拒否を確認しました。匿名roleからの情報取得RPCも権限拒否を確認しています。コメント／既読から座学確認を自動更新しない意味と、本人・回別の権限を維持します。新しい表のAPI schema cacheはcommit時に再読込通知を送っています。

Auth configのdry-run read-only監査では、既存production Site URLと完全一致callbackを確認しました。preview callbackやwildcardは追加せず、Auth・Google provider・会員権限・プラン・domainは変更しません。Dockerの強制停止や新しい有料サービスの作成も行いません。

### 配信と検証・rollback

配信は公開gitのcleanなmain、HEAD=origin/main、同SHAの最新push CI両job成功を検証する `npm run deploy:production` を使用します。guardの実装と条件は変更していません。既存の無料静的Pages project `pokeca-note` のProduction/mainへ配信し、HTML/JS/CSSのbyte・headers・callback、匿名REST/Storage拒否と、本番asset＋架空Auth/REST/Storage fixtureによるSP/PCのコメント・確認・通知・参加・削除・連続保存を検証します。実際の本人データへfixtureを送信しません。

直前の既知正常rollback先は [9e25853a](https://9e25853a.pokeca-note.pages.dev)（ID `9e25853a-28f5-4655-8bd7-69cdb56c1b77`、source `22658352776736dd190a04182a08b0b0651ff7f4`）です。静的配信だけを戻し、既存・新規の確認状態、既読、通知、参加者、予定、原本共有、本文・画像を巻き戻したり削除したりしません。必要なら[通知の限定停止](../supabase/operations/pause-study-notifications.sql)または[参加リンク・予定の限定停止](../supabase/operations/pause-practice-links-plans.sql)を選び、コメント投稿による自動確認の旧仕様は復活させません。

物理スマートフォンのOS選択ハンドル・OSキーボード・実支援技術・本人Google同意・実会員による一連の実操作は未検証です。公開ブラウザfixtureと隔離DBの実Auth/REST試験を、本人の実操作検証とは区別します。


## PR25〜28：お知らせ入口と読む画面の整理（2026-12-26）

本人承認の対象は136〜139の一式。ベル単独では先行配信せず、共有文脈・公開状態表示・SP操作整理のCIと独立レビューを揃え、依存順にhead固定mergeする。最終clean main同SHAの両CI成功後、既存production guardから既存無料PagesのProduction/mainへ配信する。schema/migration/Auth/siteURL/公開範囲の変更はなく、既存内容の書換え・通知backfill・本番試験投稿は行わない。

最終main SHA・CI・各merge SHA・deploy ID・immutable URL・公開asset検証結果は[PR28の配信記録](https://github.com/yoshin04/pokeca-note/pull/28)へ記載する（SHAと配信結果の自己参照を避ける）。反映前の既存配信は `7243f040-fb73-43fa-9456-eba6ab8421a8` / main `1e36bab25b3e8c063c529072458738ba1f3d5791`。切り戻しが必要なら既存Pagesのその配信へ戻し、DBやAuthは変更しない。未実施の切り戻しを実行済みとしない。

公開画面のfixture操作と、隔離した本番スキーマ再現環境での実Auth/RESTを区別して確認する。本人Googleログイン・物理OS keyboard・実支援技術はこれらの検証に含まれない。公開assetはbyte/headers/callback/匿名権限を確認し、個人値を公開せず既存データとschema/Authの非公開fingerprintを前後比較する。画面整理の代表比較は[UI原則](mobile-reading-ui.md)を参照。


## 標準ベルと参加前の練習案内（2026-12-28）

本人承認のPR29（標準Lucide bell／未読badge）とPR31（参加前の公開用案内名・開催日時・場所）を統合しました。必要なschemaは`202612280001_practice_invitation_preview.sql`だけで、正式draft lifecycleや既存資料のcore統一はこの配信に含めません。既存資料・会員・画像等25表の非公開fingerprint、Auth/siteURLの読み取り監査、隔離SQL／本番transactionのrollback予行を確認し、migration内で既存内容不変を検証してからcommitしました。

初回配信はmain `4116020dac493bdf9c14c0a48abc7759e569a410`、両CI [52212427279](https://github.com/yoshin04/pokeca-note/actions/runs/52212427279)、Production deployment `6224201b-9f45-49d4-a4f4-f8dcac4d0c71`です。正規URLは https://pokeca-note.pages.dev 、初回固定URLは https://6224201b.pokeca-note.pages.dev です。その後の文書整合を含む最新main／CI／配信IDと検証範囲は[PR31の運用記録](https://github.com/yoshin04/pokeca-note/pull/31)に維持します。

公開assetのbellと招待案内は架空Auth/RESTで操作し、実匿名RPC／REST／Storageの拒否と区別して検証しました。本番の有効tokenを新しく試験発行せず、実会員や資料への試験投稿・削除をしていません。本人Google／物理OS／本人アカウント通しは未検証です。

静的UIの機能rollback先は初回配信直前の既知正常 `9bdc0da5-cd94-4f77-90b2-c7d0e4e590e8`（source `f19d25e94115edac26cb3b26fa4d2123c311cb63`）です。schemaのnullable案内名や新しいリンクを削除せず、旧descriptorの非公開テーマ非出力も維持します。必要な限定停止は新projectionのexecuteをanon/authenticatedから取り消す方法で、旧参加・会員・本文・画像を巻き戻しません。


## 明示下書き・デッキ入口・ブランド整列（2026-12-28、PR33〜35）

本人が3PRのmerge、承認時固定24件のcore共有統一、本番反映を承認。PR33→34→35をhead固定で統合し、main取込後の競合/局所操作と最新両CIを確認してから、clean main同SHAを既存guardで無料Pages Production/mainへ配信する。Auth/siteURLや会員roleを変更せず、本番実会員への試験投稿/削除を行わない。

必要schemaは`202612280002_explicit_publication.sql`。内部準備flagとは別の業務公開状態、guestは参加回へのprivate原本+grant、coreはcore公開を保持する。旧固定コピーのpractice FKと回別comment/review contextは統合しない。既存24件だけを固定manifest・版/scope/内容条件でcoreへ変え、将来draftを巻き込まない。欠損/未完了/競合があれば中止する。schemaとscope更新は同一transactionで内容/owner/FK/他表不変、再実行無更新を確認する。非公開manifest/rollback記録は公開repoへ含めない。

適用/公開の最終main・各merge・CI・migration・固定件数/不変証拠・deploy IDとimmutable URLは[PR35運用記録](https://github.com/yoshin04/pokeca-note/pull/35)に維持する。自己参照SHAだけの追加PRは作らない。直前の配信は`05fa71de-869a-4fbe-b4a4-9c20ec938fee` / source `b123e2ea1286d9c46d5ddb3cd27aaff144db9e9e`。

公開後のrollbackは公開履歴をdraftへ戻したりschema/本文/画像/会員を削除しない。scope rollbackは同じ固定集合と内容条件に限定し、公開後の個別変更があれば停止する。旧UIへ単純に戻すと新backendの安全なdraft既定と明示操作が一致しないため、下書き対応済みの配信をUI rollback先にするか書込みを止めた復旧buildをguardで配信する。旧UI・旧保存RPCを無条件復活させない。transaction予行は全体rollbackでschema/historyまで復元したが、公開後の実rollbackを実行済みとはしない。

公開asset+架空Auth/REST/Storageで下書き→公開→更新/画像/連続作成、デッキdialog、brand整列、既存bell/中央配置を確認し、実匿名拒否と本番read-only監査を別の証拠として扱う。本人Google・物理OS・実支援技術・本人アカウント通しは未検証。
