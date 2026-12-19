# 公開版のポケモン検索と代表画像

公開URLは https://pokeca-note.pages.dev/#/deck-types です。ログイン後「デッキ種類」→新規登録/編集で、日本語名・ひらがな・英名を使って代表ポケモンを検索し、メインとサブ（任意）を選択します。同じポケモンの重複は拒否し、保存・再編集・一覧でもメイン→サブの順を保持します。

## 公開ビルドで無効だった理由と修正

以前は`createPokemonCatalog(import.meta.env.DEV)`がfalseを「利用不可」と扱い、LANキャッシュ用adapterだけを提供していました。このため公開版では要求された検索/画像が欠けていました。現在はDEV時のlocal adapterとproduction時のpublic network adapterを区別し、productionでも検索と画像URLを提供します。アプリの認証/権限やDB形式は変えていません。

名前一覧はPokeAPI公式repositoryの`pokemon_species_names.csv`を1リクエストで取得します。日本語（language ID 1）と英語（9）、species IDだけを取り出し、件数・サイズ・ID/名称を検証します。全speciesへ個別APIリクエストを行ったり、検索ごとに通信したりしません。参照revisionは`8ad646541e6b13fd4a51734ea7444bfd4da224be`です。

画像は既存と同じPokeAPI/spritesのrevision `d7b009d97244ac1454f6ef44ed808ad5b9f8edab`の`sprites/pokemon/<ID>.png`をブラウザから直接参照します。任意URLは受け付けず、数値IDからURLを構成します。画像binaryやcatalog dumpをGit/dist/Pagesへ配布しません。CSPのconnect-srcは名前CSVの完全なpath、img-srcはこのrevisionのsprite directoryに限定します。公開HTML/JSの許可先を無制限に広げません。

## 通信・キャッシュ・権利表記

名前はbrowser内で7日間キャッシュし、同じページでの取得を共有します。期限後の通信に失敗しても検証済みcacheがあれば使用します。画像はlazy loadingと配信元のHTTP cacheを使い、アプリがサーバーへ再保存/再配布しません。名前CSVと画像のリクエストに認証キーやreferrerを含めず、入力した検索語は外へ送信しません。配信元は通常のHTTPアクセスとしてIP等を受け取ります。

画面にPokéAPI/PokeAPI-spritesのsourceリンクと画像著作権者の表記を置きます。公式一次資料は[PokeAPI利用・cache方針](https://pokeapi.co/v2)、[画像URLの説明](https://pokeapi.co/sprites)、[data/software license](https://github.com/PokeAPI/pokeapi/blob/master/LICENSE.md)、[画像LICENCE](https://github.com/PokeAPI/sprites/blob/master/LICENCE.txt)です。確認日：2026-12-20。CC0という記載をキャラクター/商標/第三者の権利保証や公式な関係と扱いません。[素材の説明](assets.md)も参照してください。

一覧取得中はloadingを表示し、失敗時は通信エラーと再取得ボタンを出します。画像失敗時は片方だけでも名前と文字アイコンを残し、選択済みのID/名前や他方の画像を消しません。画像源の障害・変更・削除や利用条件の変更に依存する点は残ります。

## 検証の区別

`src/infrastructure/pokemonCatalog.test.ts`はCSV解析/validation・取得の共有・公開URL固定・credentials/referrer省略・cache・storage拒否・通信失敗後の再取得を検証します。既存のsource許可/日本語検索/2枠ルール試験も維持します。

`POKECA_PAGES_URL=<production build URL> npx playwright test tests/public-pokemon.spec.ts`は375px/1440pxで実際の外部CSV/PNGを取得し、ひらがな検索→メイン/サブ選択→保存再編集→主だけ変更→片側画像失敗を検証します。cacheによりreload後もCSV取得は1回、外部へ認証headerやreferrerを送らず、CSP違反がないことも確認します。Auth/RESTは架空fixtureを使うため本人の会員・資料を変更しません。実DB保存はローカルSupabase fixtureの回帰で確認し、公開環境の実会員操作と区別します。スクリーンショットはignoredのdocs画像だけへ保存します。

ローカルDBの画像回帰は`POKECA_TEST_ASSETS=1 POKECA_TEST_REMOTE_SPRITES=1 npx playwright test tests/supabase.spec.ts --grep 'real DB ordered' --workers=1`で実行できます。このフラグは試験内だけで4件の名前fixtureと外部PNG応答を供給し、LAN cacheの準備を不要にします。fixture会員を作成/削除する接続先は127.0.0.1に限定し、本番DBには書き込みません。DEVの本来のLAN adapterとproductionの外部adapterの違いは維持します。
