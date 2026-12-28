# Cloudflare Pages 公開とスマホ認証

## 現行の配信規約（2026-12-25）

未mergeのPRはpreview専用です。本番はmainへのmerge後、同じ完全SHAのpush CIでsource・隔離DBの両jobが成功してから配信します。過去の未merge配信の記録は履歴であり、現行手順には使いません。

本番は公開Gitのrootで `npm run deploy:production` を実行します。固定origin、root、main、未追跡を含むclean、HEAD=origin/main、同SHAの最新push CIと両jobを検証し、公開監査・cloud専用build・dist秘密監査後に再照合して、既存無料project `pokeca-note` のProduction/mainへ完全SHA付きで配信します。任意のbranch/project/SHA上書きは受け付けません。`build:pages` 単独はpreview/隔離試験にも使用でき、本番配信の承認にはなりません。

previewは監査済みdistを `npx wrangler@4.176.0 pages deploy dist --project-name pokeca-note --branch preview-<PR番号> --commit-hash <完全SHA>` で配信します。main指定は禁止です。preview用Auth wildcardや本番設定は追加しません。

## 対象と現在地

既存 main の初期実装を基に、静的 React/Vite を無料 Pages に Direct Upload します。既存の専用 Supabase を使い、DB・Google provider・メンバー・RLS・private Storage は維持します。新しいバックエンドや課金機能は作りません。本番URLは https://pokeca-note.pages.dev/ です。本人ログインと単一account/既存project確認後に専用projectを作成し、HTTPS配信と限定callback設定を確認しました。[公開記録](production-deployment.md)を参照してください。

## 端末上の認証と作成

```sh
npx wrangler@4.176.0 login
npx wrangler@4.176.0 whoami
npx wrangler@4.176.0 pages project list
```

`login` は Cloudflare 公式のブラウザ承認と `localhost:8976` の callback を使います。本人がブラウザで正しいアカウントへサインインします。token やパスワードをチャットに貼る必要はありません。複数アカウントがある場合は本人が対象を指定してください。未認証の一時アカウント機能やトンネルで代替しません。

アカウントと既存 project を確認後、衝突しない専用名を選びます。既存の別 project へは deploy しません。以下の `<NEW_PROJECT>` は確認後の名前へ置換します。

```sh
# この固定CLI版で新規作成がWorkersへ委譲される場合のみ、初回作成に --force を付ける
npx wrangler@4.176.0 pages project create <NEW_PROJECT> --production-branch main --force
```

Direct Upload project は後から Git integration に切替できないため、当面は監査済みのローカル成果物を明示 deploy します。GitHub PR の merge は本人承認範囲で行い、本番配信前に完了します。

## 空値 env と公開ビルド

既存ファイルを上書きせず `.env.cloud.local.example` を `.env.cloud.local` へコピーし、端末のエディタで設定します。

```dotenv
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
```

URL は既存プロジェクトの `https://<ref>.supabase.co`、キーは `sb_publishable_` で始まるブラウザ公開用の値です。Google secret、service_role、管理 token、DB password は入れません。Pages 公開ビルドでは legacy anon JWT も受け付けません。

```sh
npm ci
npm run typecheck
npm run lint
npm test
npm run test:architecture
npm run test:cloud-config
npm run test:pages-build
npm run audit:public
npm run build:pages
```

`build:pages` は Vite の env ファイル読込を無効化し、継承した `VITE_*` を除去して必要な公開 URL/key と `VITE_DATA_MODE=supabase` だけを渡します。public フォルダの自動コピーと source map は無効です。出力は HTML/JS/CSS と配信設定だけに制限し、秘密パターン・画像・env・dump・map の非同梱を検査します。監査はパターン検査であり、公開するソースと成果物に私的資料や実メンバー情報が入っていないかも別途確認します。接続失敗からデモへの fallback はありません。

```sh
npm run deploy:production
```

`--branch main` を手動でfeature commitへ付ける旧手順は廃止しました。ビルドはローカルで行い、Pages へソースや env ファイルを渡しません。`_headers` で CSP・nosniff・frame 拒否・Referrer-Policy と callback の no-store、標準SPA fallbackで `/auth/callback` のパスとクエリを保ちます。`/index.html` へのrewriteはcanonical 308を起こすため設定しません。

## 公開 URL 確定後の Supabase / Google

安定した本番 origin を `https://<NEW_PROJECT>.pages.dev` とした場合：

- Supabase Auth Site URL：`https://<NEW_PROJECT>.pages.dev`
- Supabase Auth redirect allowlist：`https://<NEW_PROJECT>.pages.dev/auth/callback` を完全一致で追加。
- PC 開発を継続する場合だけ `http://127.0.0.1:5186/auth/callback` 等の必要な既存 local callback を保持。
- preview 全体を許可する `https://*.pages.dev/**` や無制限 wildcard は追加しません。
- Google OAuth Web client の承認済み redirect URI は引き続き `https://<ref>.supabase.co/auth/v1/callback`。アプリの `/auth/callback` を Google の redirect URI にしません。
- Google 側で追加が必要なら、承認済み JavaScript 生成元へ正確な本番 origin を登録します。テスト公開中は利用する本人を Google のテストユーザーへ追加します。

Auth の現在値を読み、Site URL と追加 allowlist だけを対象に変更・再確認します。ローカル config 全体の一括 push、Google secret の再設定、管理者や会員の更新、DB migration は不要です。管理 credential が利用できなければ Dashboard の Authentication → URL Configuration で本人が上記を設定します。秘密や設定レスポンス全体を PR やログへ保存しません。

スマホは本番 HTTPS URL を同じブラウザで開き、Google ログイン開始から callback まで進みます。PKCE verifier は開始したブラウザ内にあるため、別ブラウザへの途中切替や callback URL のコピーをしません。招待 URL の token は sessionStorage に保持し、URL から除去して callback 後に復帰します。未承認者には資料を表示せず、承認/招待受諾後にのみ通常画面へ進みます。

## 公開後の確認と制限

HTTPS の `/`、`/auth/callback`、hash route、招待 URL、静的 assets を確認します。未認証 REST の資料・メンバー・練習・コメント・Storage 一覧が公開されないこと、375px と PC の表示、PKCE の S256・正確な redirect、予定 URL/ICS の情報範囲を確認します。Google の実同意とスマホ本体は本人の操作が必要で、自動 viewport 試験とは分けて報告します。

ポケモン画像とカタログのLANキャッシュは同梱しません。公開版はPokeAPI公式repositoryの名前CSVとsprite URLをブラウザから取得し、日本語検索とメイン/サブ選択・画像表示を提供します。障害時は名前/文字表示を残します。[取得元・cache・権利表記と検証](public-pokemon.md)を参照してください。private Storageの本文画像は従来どおり短命signed URLで取得します。

## 無料枠と rollback

今回使うのは静的 Pages と `pages.dev` の HTTPS です。Pages Functions、Workers、R2、独自ドメイン購入、有料プランへの変更は行いません。公式資料の Free 枠は月500 builds、最大20,000ファイル、単一ファイル25MiBです。Supabase の Auth/DB/Storage/転送枠は別で、無制限や恒久無料を保証しません。上限に達した場合は本人へ相談し、自動課金変更をしません。

問題発生時は Cloudflare Dashboard → Workers & Pages → 対象 project → Deployments から保持中の既知の正常 production deployment へ Rollback します。初回で正常版がなければ修正した静的成果物を再ビルド・監査して同じ専用 project へ配信します。DB/RLS/メンバーを巻き戻す必要はありません。認証の不具合なら記録した以前の Site URL/allowlist へ限定的に戻します。保持期間を過ぎた deployment へは rollback できないため、Git commit と再ビルド手順を記録します。

一次資料：[Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/)・[Pages limits](https://developers.cloudflare.com/pages/platform/limits/)・[Rollback](https://developers.cloudflare.com/pages/configuration/rollbacks/)・[Supabase redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls)・[Google provider](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)。確認日：2026-12-19。

## item155の自動収集構成

日次の重い解析は公開repo標準Actionsへ分け、Pages Functionsは `/api/metagame/collection` のadmin controlだけ。有効化は独立review/CIの確認後に行い、配信と初回実行の結果をPR38と運用報告へ記録する。`build:collection` がFunctions bundleとAPI限定route/秘密非同梱を検査し、production guardでも実行する。`_routes.json` で静的pathをFunctions対象にせず、架空demoは全Functionsを除外する。旧「Functionsを作らない」は初回静的配信の範囲を指す。新運用/無料枠の制約は [collection.md](metagame/collection.md) を参照。
