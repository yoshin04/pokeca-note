# 公開版のポケモン検索と代表画像

公開URLは https://pokeca-note.pages.dev/#/deck-types です。ログイン後「デッキ種類」→新規登録/編集で、日本語名・ひらがな・英名を使って代表ポケモンを検索し、メインとサブ（任意）を選択します。同じポケモンの重複は拒否し、保存・再編集・一覧でもメイン→サブの順を保持します。

## 公開ビルドで無効だった理由と修正

以前は`createPokemonCatalog(import.meta.env.DEV)`がfalseを「利用不可」と扱い、LANキャッシュ用adapterだけを提供していました。このため公開版では要求された検索/画像が欠けていました。現在はDEV時のlocal adapterとproduction時のpublic network adapterを区別し、productionでも検索と画像URLを提供します。アプリの認証/権限やDB形式は変えていません。

PokeAPI公式repositoryの`pokemon_species_names.csv`、`pokemon.csv`、`pokemon_forms.csv`、`pokemon_form_names.csv`を各1回（計4リクエスト）取得します。日本語（language ID 1）と英語（9）、species/variety/formの対応を取り出し、件数・サイズ・ID/名称を検証します。全speciesへ個別APIリクエストを行ったり、検索ごとに通信したりしません。参照revisionは`b5b860c21d16c158c53cf5a26bc576fac17ea1e9`です。

画像は既存と同じPokeAPI/spritesのrevision `d7b009d97244ac1454f6ef44ed808ad5b9f8edab`の`sprites/pokemon/<ID>.png`をブラウザから直接参照します。任意URLは受け付けず、数値IDからURLを構成します。画像binaryやcatalog dumpをGit/dist/Pagesへ配布しません。CSPのconnect-srcは上記4つのCSVの完全なpath、img-srcはこのrevisionのsprite directoryに限定します。公開HTML/JSの許可先を無制限に広げません。

## 通信・キャッシュ・権利表記

名前はbrowser内で7日間キャッシュし、同じページでの取得を共有します。期限後の通信に失敗しても検証済みcacheがあれば使用します。画像はlazy loadingと配信元のHTTP cacheを使い、アプリがサーバーへ再保存/再配布しません。名前CSVと画像のリクエストに認証キーやreferrerを含めず、入力した検索語は外へ送信しません。配信元は通常のHTTPアクセスとしてIP等を受け取ります。

画面にPokéAPI/PokeAPI-spritesのsourceリンクと画像著作権者の表記を置きます。公式一次資料は[PokeAPI利用・cache方針](https://pokeapi.co/v2)、[画像URLの説明](https://pokeapi.co/sprites)、[data/software license](https://github.com/PokeAPI/pokeapi/blob/master/LICENSE.md)、[画像LICENCE](https://github.com/PokeAPI/sprites/blob/master/LICENCE.txt)です。確認日：2026-12-20。CC0という記載をキャラクター/商標/第三者の権利保証や公式な関係と扱いません。[素材の説明](assets.md)も参照してください。

一覧取得中はloadingを表示し、失敗時は通信エラーと再取得ボタンを出します。画像失敗時は片方だけでも名前と文字アイコンを残し、選択済みのID/名前や他方の画像を消しません。画像源の障害・変更・削除や利用条件の変更に依存する点は残ります。

## 検証の区別

`src/infrastructure/pokemonCatalog.test.ts`はCSV解析/validation・取得の共有・公開URL固定・credentials/referrer省略・cache・storage拒否・通信失敗後の再取得を検証します。既存のsource許可/日本語検索/2枠ルール試験も維持します。

`POKECA_PAGES_URL=<production build URL> npx playwright test tests/public-pokemon.spec.ts`は375px/1440pxで実際の外部CSV/PNGを取得し、ひらがな検索→メイン/サブ選択→保存再編集→主だけ変更→片側画像失敗を検証します。cacheによりreload後も各CSV取得は1回、外部へ認証headerやreferrerを送らず、CSP違反がないことも確認します。Auth/RESTは架空fixtureを使うため本人の会員・資料を変更しません。実DB保存はローカルSupabase fixtureの回帰で確認し、公開環境の実会員操作と区別します。スクリーンショットはignoredのdocs画像だけへ保存します。

ローカルDBの画像回帰は`POKECA_TEST_ASSETS=1 POKECA_TEST_REMOTE_SPRITES=1 npx playwright test tests/supabase.spec.ts --grep 'real DB ordered' --workers=1`で実行できます。このフラグは試験内だけで4件の名前fixtureと外部PNG応答を供給し、LAN cacheの準備を不要にします。fixture会員を作成/削除する接続先は127.0.0.1に限定し、本番DBには書き込みません。DEVの本来のLAN adapterとproductionの外部adapterの違いは維持します。

## メガ進化とEnterの修正（2026-12-20）

[一次資料の三階層モデル](https://pokeapi.co/how-tos/pokemon)ではspeciesは種族、pokemonは能力等の異なるvariety、formは見た目等を表します。[is_megaの定義](https://pokeapi.co/v2)とCSVの対応を使い、メガ進化だけを通常種族に追加しました。通常種族IDは既存互換のまま、メガは`pokemon_forms.pokemon_id`（variety ID）で保存/画像参照し、form自身のIDを画像IDとして使いません。例：リザードン6、メガリザードンX 10034、Y 10035（form IDは10134/10135）。DB migrationや既存レコードの書換えは不要です。

確認revisionでは`is_mega=1`が97件（version group 15が30件、16が18件、31が49件）、全件に日本語form名と対応するsprite pathがあります。最新版としてメガゲッコウガ10294、メガライチュウX/Y 10304/10305、メガルカリオZ 10310等も含みます。sprite repository treeで97件すべての存在を確認し、代表の新旧画像は実ブラウザで取得しました。これは供給元の収録状況の確認であり、あらゆる発表済み/将来のメガの完全収録を保証しません。このrevisionにないものや名前/画像不明のものを推測して追加しません。

日本語名はsourceの全角X/Y等をNFKCで統一し、ひらがな/全角英字でも検索できます。ニャオニクスの性別・シャリタツの姿等で日本語名が同一の場合は元の非メガform日本語名を括弧に追加します。日本語の補助名がない場合はsourceのidentifierを表示して識別し、公式日本語名を捏造しません。画像は同じ固定sprite revisionで97件を提供できるため変更していません。

以前のshared dialogは検索欄Enterで先頭候補を選び、フォーム内のポケモン検索欄はEnterで親formの暗黙送信を起こしていました。修正前の公開URLで後者を再現しました。現在は検索欄の入力でローカル絞り込みだけを行い、Enter/モバイルの完了キーで選択も保存もしません。IME composition中/229のキーは候補移動・選択として解釈せずIMEへ任せます。確定は候補のクリック/タップ、または候補へfocusしてEnter/Space、保存は既存の保存ボタンで行います。検索ボタンは追加していません。

production buildの375px/1440pxでEnter・composition start/end・isComposing/229・メガX/Y検索/実画像/保存再編集・新しいメガ画像・取消を検証します。ローカル実DBにもX/YのIDと日本語名を保存し、新しいメガへ主だけ変更してサブを維持する2ケースが成功しました。実機IME/OS完了キーそのものの確認は本人確認と区別します。

## メガ候補の発見・継続ユーザーcacheの修正

再報告を受け、公開供給元の実データを再監査しました。固定revisionは通常species 1,025件とmega variety 97件、合計1,122件で、数値IDも1,122種類でした。97件は同じformの重複カウントではありません。X/Y/Z、性別、色、姿など供給元が別variety IDを割り当てたものを区別します。名前に「メガ」を含む通常speciesのメガニウム・メガヤンマ2件は97件へ含めません。

確認した不足は、「メガシンカ」「メガ進化」の語が正式名の部分一致にならないことと、画面内の簡易候補が12件で途切れ、続きへの導線がないことです。かな/カナ・一般名・正式名・空白区切り・末尾exを正規化して検索し、「一致する全N件から選ぶ」で全候補dialogを開けるようにしました。通常名（例：リザードン）から通常/X/Yを見比べられます。「メガシンカ」は「メガ」を含む名前の検索として扱うため、上記通常species2件も検索結果に含みます。

公開名cacheはschema 3へ更新し、revision・schema・mega件数・行の形式を検証します。古いspecies-only cacheや旧schemaを7日間の期限内でも再利用せず、公開の4CSVから自動取得します。手動のcache削除は不要で、保存済みデッキやAuthのstorageは削除しません。同時loadは同じ取得Promiseを共有し、完了後はcache期限を再確認できます。期限切れの検証済みcacheだけは通信障害時のfallbackとして使用します。

開発サーバーの任意local cacheがspecies-onlyだった場合も公開データを取得し、メガの画像にはvariety IDの公開spriteを使います。これは公開bundleのcacheとは別経路です。旧公開版も古いspecies用keyとmega-v2 keyは分離されていたため、「元のspecies cacheがあるだけ」が今回の全原因と断定していません。旧mega keyに不完全な行が残った場合は受け入れてしまう弱点もschema 3で防ぎます。アプリによるService Worker登録はなく、公開HTMLはno-store、JSは内容hash付きです。

自動試験では元のspecies keyと不完全な旧mega cacheを持つ継続ブラウザを用意し、供給元のCSV/PNGを実取得します。Auth/RESTだけを架空fixtureへ隔離し、本人資料を読んだり保存したりしません。表示対象は供給元の収録範囲内で、未収録の種や未提供画像を推測追加しません。

修正前の公開版では、不完全な旧mega-v2 cacheを注入した継続ブラウザで、cache内容以外の通常種も候補から消えることを再現しました。修正版の公開build previewでは、同じ旧cacheを残したまま4CSVを取得し、メガを含む97 distinct variety、通常名からX/Y、かな・メガシンカ/メガ進化・exの検索、全99候補と後方のメガセグレイブへの到達、実画像、保存・再編集、Enter/IME・取消を375px/1440pxで確認しました。Auth/RESTはfixture、外部CSV/PNGは実配信です。本人端末に残っていたcache内容そのものを取得した試験ではありません。

上記と同じ条件を本番 `https://pokeca-note.pages.dev/` へ配信した `8dbef4c` でも再実行し、Auth/callbackを含む9件が成功しました。公開HTML/JS/CSSは監査済みdistとbyte単位で一致しています。[配信commitとrollback](production-deployment.md)を参照してください。
