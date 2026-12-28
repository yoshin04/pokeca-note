# ポケカ学習ノート

日本語の座学・対面考察・動画研究を、権限を守って練習仲間と共有するWebアプリです。React / TypeScript strict / Vite / Supabase Auth・Postgres・非公開Storageを使用しています。実メンバー情報、認証情報、DBデータ、画像binaryは同梱せず、代表画像は外部配信元から表示します。Cloudflare Pagesで[本番公開中](https://pokeca-note.pages.dev/#/studies)です。配信commit・認証設定・検証・rollbackは[公開記録](docs/production-deployment.md)を参照してください。

初期実装は [PR #1](https://github.com/yoshin04/pokeca-note/pull/1) で main へ統合済みです。UI/公開準備はPR #2でmainへ統合済みです。公開時の配信設定修正もPR #3でmainへ統合済みです。

## 機能

- 座学ライブラリの検索・詳細条件、1つのリッチテキスト本文（見出し/箇条書き/画像）、使用・相手デッキ種類の指定。
- 個人下書き、コア公開、練習会参加者への原本参照共有。明示共有した回では原本の最新保存内容と参照画像を閲覧できます。旧共有資料は固定版として保全します。
- 全体/選択文章レビュー、返信、解決/再開。本文変更時は引用の対応を確認し、別文章に誤って再配置しません。
- デッキ系統/型とメイン・任意サブの代表情報。カードビルダー、公式コード取込、適法性判定は対象外です。
- 練習会の日時/場所/複数行テーマ/参加者/資料、Google予定リンクとICS。予定には私的なテーマ詳細/本文/参加者を含めません。
- Googleログイン、承認待ち、管理者による追加/役割/停止、失効可能な単回招待。ログインだけでは資料を読めません。
- スマホ/PCの一覧・専用登録・専用編集・読取詳細、履歴移動、未保存確認、検索条件保持。

## デモを起動

Node.js 22.12以上（推奨24）、npmを使用します。

```sh
git clone https://github.com/yoshin04/pokeca-note.git
cd pokeca-note
git switch main
npm ci
npm run dev
```

`http://127.0.0.1:5173/`を開きます。既定は明示的なデモで、架空データをそのブラウザのlocalStorageにだけ保存します。実認証/ユーザー間権限の検証用ではなく、個人情報や本物の資料を入力しないでください。Supabase接続失敗でデモへ切り替わることはありません。

## ローカルSupabaseとGoogle認証

Docker起動後に`npx supabase start`、`npm run dev:auth`で実アダプタの`http://127.0.0.1:5185/`を開きます。Google Web OAuth clientは利用者が設定し、秘密は端末の`.env.supabase.local`へ入力します。空のテンプレートと診断/再起動補助を同梱しています。[Google設定と初期管理者](docs/auth-setup.md)を参照してください。特権キー/Google secretをVITE_変数へ入れません。

最初の管理者は、確認済みの本人Auth UUIDを信頼したDB操作で明示設定します。先着admin化、メール一致による独自統合、自動コア昇格はありません。ログアウトはこの端末のセッションを除去し、失効JWTもDBで拒否します。

## 検証

```sh
npm run typecheck
npm run lint
npm test
npm run build
npm run audit:public
# Docker / local Supabase起動後
npx supabase test db
npx supabase db lint --level warning
node scripts/membership-integration.mjs
node scripts/local-integration.mjs
# Chromeをインストールし、別ターミナルでnpm run devを起動
npm run test:mobile
```

SQL/HTTP試験はローカルの架空fixtureを作って片付けます。CLIで得た管理キーはテストプロセス内だけで扱います。Google開始はローカルintercept、成功PKCE交換はローカルメール受け口を使う試験として明示し、外部メール/DMは送りません。CIは型/lint/unit/build/公開ファイル監査を実施し、Docker・実OAuth・実機試験を実行済みと見せません。

画像試験は素材を同梱しないため既定でskip。権利/提供条件を別途確認してローカルキャッシュを用意した場合だけ`POKECA_TEST_ASSETS=1 npm run test:mobile`で実施します。実LAN試験は`POKECA_LAN_ORIGIN`を自身の開発サーバーoriginに設定した場合のみ動きます。ポート5184は一時的な実アダプタ試験用です。

## 設計と制限

[アーキテクチャ](docs/architecture.md)ではRLS/RPCの境界、StorageコピーとDB公開の二段階処理、本文revision/アンカー、非破壊な旧データ互換を説明しています。

- 管理者も他人の下書きは読めません。役割変更は検証済みRPCのみ、参加取消/停止後もDB/Storageで拒否します。
- 現行環境pointerと過去環境を分離。初期H/I/J・最新Jは架空の検証設定で、公式現在値や自動判定ではありません。
- 共同編集、自動予定同期、動画保存、カード連携/コード取込/適法性判定は対象外。
- 実Googleには利用者のclient/同意画面設定が必要。LAN HTTPはS256用WebCryptoがなく、スマホのlocalhostはPCではありません。モバイル実認証は信頼済みHTTPSのアプリ/API/callbackが必要です。
- viewport試験は実機本体/OSキーボード/OS選択画面の試験とは異なります。実Googleアカウントと実機を確認済みとは主張しません。
- signed URLは最大120秒残存、保存済み内容は回収不可。約952KBのJSサイズ警告は最適化課題です。

## 公開範囲と権利

第三者画像、キャッシュ、調査mock、スクリーンショット、ログ、env実値、DBダンプ、実メンバー/メール情報、個人LANアドレスはコード/履歴に含めません。ループバックURLは開発設定、example.invalid等は試験fixtureです。

本人作成コードの再利用ライセンスは未設定です。公開閲覧と再利用許諾は別で、依存OSSは各ライセンスに従います。Pokémon等の名称・素材に勝手にライセンスを適用せず、権利保証や公式関係を主張しません。[第三者素材と任意のローカル補助](docs/assets.md)を参照してください。

既存クラウドSupabaseへの接続はローカルと別の`.env.cloud.local`と`npm run dev:cloud`（PC5186）を使用します。[接続先/スキーマの事前監査](docs/cloud-connection.md)を済ませるまでDB適用は行いません。`npm run test:cloud-config`で公開キー限定/接続先分離の設定検証を行えます。

認証環境の区別・空値設定・初期管理者の安全な承認と再読込は [Google認証と初期管理者の運用](docs/cloud-admin-operations.md) を参照してください。開発時の完了条件は [開発規約](CONTRIBUTING.md) を参照してください。

責務・依存方向・汎用UIの配置は [architecture](architecture.md)、移行判断と制約は [ADR 0001](docs/adr/0001-clean-boundaries.md) を参照してください。`npm run lint` で依存方向、`npm run test:architecture` で境界ルール自体を検証します。

表示とdomainの境界・旧URL互換の詳細は [ADR 0002](docs/adr/0002-domain-meaning-and-routes.md) を参照してください。座学URLは `http://127.0.0.1:5186/#/studies`、デモは `http://localhost:5173/#/studies` です。見出しを変更してもルートIDは変えません。

domainの業務別配置と保存DTOの分離は [ADR 0003](docs/adr/0003-business-module-names.md) を参照してください。

## Cloudflare Pages とスマホでの利用

[公開・空値env・認証の設定・無料枠・rollback・制限](docs/cloudflare-pages.md)に正規ログインからHTTPS公開までの手順をまとめています。公開用は `npm run build:pages` を使い、既存SupabaseのURL/publishable keyだけを組み込み、デモfallback・画像cache・env・source mapを含めません。本番URLは https://pokeca-note.pages.dev/ です。実Google同意とスマホ本体の操作確認は本人確認が残ります。

[コンテンツ中心の操作配置とSP入力](docs/content-navigation.md)では、プロフィールメニュー内の更新/ログアウト、座学と練習の導線、SPの全幅選択欄と展開候補dialogを説明しています。`POKECA_UI_URL=http://127.0.0.1:5190 npx playwright test tests/pages-ui.spec.ts` で、別途そのポートに起動したデモの320〜430px/PC回帰を実行できます。実Google同意・実機本体の確認は別途必要です。

公開前の試験と公開後のHTTPS確認、実機の未確認範囲は[公開準備の検証記録](docs/deployment-verification.md)で区別しています。

選択候補が小さいという実機指摘には、[SP下部シート/PC選択dialog](docs/selection-dialog.md)で対応しています。候補行自体を56px/17pxにし、検索・独立スクロール・キャンセル・キーボード操作を提供します。

本番のスマホURL：**https://pokeca-note.pages.dev/#/studies**。[配信commit・Supabaseの限定callback・公開検証・rollback](docs/production-deployment.md)を記録しています。

公開版の日本語名検索・メイン/サブ画像選択は[外部PokeAPIデータ/画像adapter](docs/public-pokemon.md)を使用します。名前はbrowser内cache、画像は配信元のHTTP cacheを使い、外部へ検索語・認証キー・資料は送りません。[出典/credit/利用条件と制限](docs/assets.md)も記載しています。

メガ進化も日本語名で検索でき、X/Y等を区別して代表画像を保存できます。検索欄のEnter/IME確定では選択や保存をせず、候補の明示選択で確定します。[収録revision・新メガの確認範囲・操作仕様](docs/public-pokemon.md#メガ進化とenterの修正2026-12-20)を参照してください。

デッキ種類には登録済み環境からレギュレーションを指定でき、新規は現行環境を初期値にします。Hレギュは本人指定の有効H/I/J・最新Jを維持し、エクストラも既存設定を使用します。[選択肢の管理・非破壊移行・rollback](docs/deck-type-regulation.md)を参照してください。

入力Enter・保存前画像・再試行・端末内下書きの挙動と検証は[入力と明示保存](docs/explicit-save.md)を参照してください。

## 練習への原本参照共有

新しい練習共有は本文・画像をコピーせず、所有者の原本を参加者が閲覧します。後の保存も反映し、同じ回への再送は関連一件に収束します。既存固定版は「旧共有資料」として保全します。[使い方・権限・旧版・移行/rollback・検証状態](docs/reference-sharing.md)と[ADR 0004](docs/adr/0004-reference-practice-sharing.md)を参照してください。

練習回の参加者検索・複数追加・再試行と権限範囲は[参加者追加の操作](docs/practice-members.md)を参照してください。

座学の使用デッキ索引・分類・件数と検証範囲は[座学辞書ガイド](docs/study-deck-dictionary.md)を参照してください。

座学一覧では投稿主のカードからも、詳細と同じ影響確認を経て座学を削除できます。共有解除とは異なる原本削除です。権限・旧固定版・画像回収・rollbackは[座学の削除](docs/study-deletion.md)を参照してください。

本文の単独URLはドメイン・URL・開く操作のカードになります。外部ページの自動取得や本文の書換えは行いません。[URLカードの仕様とrollback](docs/study-bookmarks.md)。

「自分が未確認の他の人の座学だけ」で、自分の内容version別・元資料／練習回別の確認待ちを探せます。開くだけでは済みにならず、「確認しました」を押したときだけ確認済みにします。[本人状態・移行・取消・rollback](docs/personal-study-review.md)、[ADR 0005](docs/adr/0005-personal-content-review.md)。

本番配信はCI成功済みのcleanなmainだけを `npm run deploy:production` で配信します。未mergeはpreview専用です。[現行配信規約](docs/cloudflare-pages.md)と[開発規約](CONTRIBUTING.md)を参照してください。

[座学のコメントペイン](docs/comment-pane.md)では、PCの右ペインとスマホの引用付きシート、スレッド操作、検証範囲とrollbackを説明します。

[画面の日本語と用語集](docs/ui-glossary.md)に、座学・原本・回別コメント・共有解除と削除・座学の確認の区別と棚卸し範囲をまとめています。

[明示的な座学の確認とアプリ内お知らせ](docs/study-notifications.md)では、内容版ごとの確認、自己通知を除くコメント／返信通知、既読との分離、回別RLS、移行と限定停止を説明します。

[練習リンク・デッキ予定・座学の提出](docs/practice-links-and-plans.md)では、承認済み会員の明示参加、リンク期限と失効、本人専用の予定、参加を妨げない提出案内とrollbackを説明します。

本人のスマホで試すUIは[架空データ専用デモ](docs/review-demo.md)から開けます。本番に接続せずブラウザ内だけで動き、cloud接続preview・隔離DB試験・実機未検証と区別します。

新規座学は[保存して次を書く](docs/consecutive-studies.md)から、使用・対面の条件を引き継いで続けて作成できます。

座学の一覧・詳細・編集には[実際の公開状態](docs/study-publication.md)を表示します。保存済みの下書き管理とは区別します。

[PCコンテンツの中央配置](docs/desktop-content-layout.md)に、左ナビを除く中央寄せ・ページ幅・SP維持と検証範囲をまとめています。
