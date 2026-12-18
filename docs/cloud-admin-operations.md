# Google認証と初期管理者の運用

## 接続先を区別する

| モード | 起動 | PC開始URL | 保存先 |
|---|---|---|---|
| デモ | `npm run dev:lan` | `http://localhost:5173/` | ブラウザ内の架空データ |
| ローカル実認証 | `npm run dev:auth` | `http://127.0.0.1:5185/` | DockerのローカルSupabase |
| クラウド実認証 | `npm run dev:cloud` | `http://127.0.0.1:5186/` | 明示指定した既存Supabase |

環境ごとのAuth UUID・会員・資料は別物。ローカルの管理者IDや会員をクラウドに移さない。クラウド接続はアプリの外部公開ではない。本人が操作するPCとサーバープロセスの稼働が必要。

## 空値から設定する

既存ファイルを上書きせず、テンプレートをコピーしてローカルエディタで入力する。秘密はチャット・PR・ログへ貼らない。

```sh
cp -n .env.supabase.local.example .env.supabase.local
cp -n .env.cloud.local.example .env.cloud.local
```

ローカルGoogle provider用 `.env.supabase.local`:

```dotenv
SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID=
SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET=
```

クラウドのブラウザ接続用 `.env.cloud.local`:

```dotenv
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
```

後者はHTTPSの `https://<PROJECT_REF>.supabase.co` とpublic publishable/anonキーだけ。service_role/secretキーやGoogle client secretをVITE変数へ入れない。クラウドGoogle providerのClient ID/Secretは対象DashboardのAuthentication → Sign In / Providers → Googleに本人が入力する（信頼したCLIによる限定設定も可）。ローカル秘密ファイルを編集してもクラウド設定は自動変更されない。

Google CloudのOAuth Web clientで、使用する環境のoriginとSupabase callbackを登録する。Testingでは本人をTest usersへ追加し、既存ローカル設定を消さない。

| 設定 | ローカル | クラウドPC開発 |
|---|---|---|
| JavaScript origin | `http://127.0.0.1:5185` | `http://127.0.0.1:5186` |
| Google redirect URI | `http://127.0.0.1:54321/auth/v1/callback` | `https://<PROJECT_REF>.supabase.co/auth/v1/callback` |
| Supabase許可redirect | `http://127.0.0.1:5185/auth/callback` | `http://127.0.0.1:5186/auth/callback` |

ローカルはproviderを有効化後 `npm run auth:restart` → `npm run auth:doctor` → `npm run dev:auth`。クラウドは対象のSite URL/許可redirectを確認後 `npm run cloud:doctor` → `npm run dev:cloud`。診断で秘密値を公開しない。

## 初期管理者を安全に承認する

1. 対象プロジェクト名/refとアプリ接続先を照合する。候補が曖昧なら変更しない。
2. 本人がその環境でGoogleログインし、承認待ち画面のAuth UUIDを伝える。メール一致による独自統合や先着adminを実装しない。
3. 信頼した管理接続で、指定UUIDのAuth user、Google identity、本人申告表示名、確認済みログインが整合することをread-onlyで検証する。表示名だけでは本人確認にならず、本人の明示依頼と指定UUIDの照合が必要。結果は真偽/件数だけ報告し、メールやトークンを出さない。
4. active adminが0件であることを確認。トランザクション内で会員管理と同じadvisory lock `873421` を取得して再確認し、指定のpendingプロフィール1件だけを `role='admin', status='active'` へ更新する。0件/複数件や不一致ならrollback。新しい関数やクライアントの昇格経路は作らず、通常操作は検証済み管理RPCに限定する。
5. コミット後、指定対象のactive adminが1件、他会員/資料件数が不変、RLSと自己変更・最後admin保護が維持されることを確認する。個人値入りSQLや出力を公開しない。
6. 本人は承認待ち画面の「承認状態を更新」、またはページ再読込。反映しない場合は同じ環境でログアウト→Google再ログイン。承認のためのパスワード変更は不要。

以後の承認・役割変更・停止は管理画面から行う。初期化SQLを繰り返し使わず、既存adminがいる環境の復旧は別の明示判断が必要。管理者でも他人の下書きは読めない。

## 今回の変更と確認範囲

クラウドの本人指定Google Auth記録を照合して初期管理者1件を承認する運用を文書化した。接続先の混同、先着admin、ローカルUUID流用を避けるためであり、アプリの自己昇格制約やRLSを緩める変更はない。AuthのGoogle identity/確認済みログイン記録が確認できても、作業者が本人のGoogle画面や実端末を操作したことにはならない。

クラウド初期設定はサンプル・ローカル会員・個人資料を移さないschema-only方式。既存ローカルmigrationとクラウドbaselineの履歴は異なるため、include-all/reset/repairによる強制適用は禁止。初回admin承認後は管理画面で環境を作成し現行設定する。Hレギュ/H・I・J/最新Jは本人指定の初期要件で、公式適法判定ではない。

既知制限：LAN HTTPではWebCrypto/secure contextがなくS256ログインを開始しない。クラウドAPIだけでは解決せず、スマホ実認証には別途承認された信頼できるHTTPSアプリが必要。実機スマホは未確認。発行済み画像signed URLは最大120秒残り、ダウンロード済み内容は回収不可。

[Google Auth公式](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) / [Google Web OAuth公式](https://developers.google.com/identity/protocols/oauth2/web-server) / [クラウド接続監査](cloud-connection.md)

今回の承認後検証：active admin 1件・会員1件・資料0件・RLS無効テーブル0件。実在するAuth sessionをDB内で照合しadmin判定を確認、トランザクション内で自己役割変更と最後admin降格が拒否されることを試験してrollbackしました。本人のブラウザセッションを取得・代行利用した試験ではありません。公開差分の秘密/個人値監査と公開ファイル監査を実施。アプリコード変更はなく、今回のローカル検証は承認操作・DB保護・URL生存・文書監査に限定しています。
