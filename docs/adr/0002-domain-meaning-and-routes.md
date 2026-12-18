# ADR 0002: domainの意味上の純粋性とASCIIルート

状態: 採用。前提headはa895d34。framework importを除くだけでは業務と表示の境界が不十分だったため修正した。schema・権限・実環境設定は変えない。

## 実exportと呼出元の監査

| 移動元の責務 | 分類と根拠 | 移動先 |
|---|---|---|
| domain/unified: heading/paragraph/attrs生成、画面の見出し、空本文テンプレート | Tiptap編集/表示専用。StudyPage、editor hook、検索投影から参照 | presentation/features/studies/editorDocument |
| domain/plainText: editorのcontent/textを再帰的に読む | editor JSONの読み方でありアンカー一致条件ではない | 同feature/editorText |
| domain/deckTypes: typeLabel、selectedType、仮iconと旧ラベル解析 | 選択・表示のview model。保存済みdescriptorを優先する互換挙動はそのまま | presentation/features/decks/deckViewModel |
| domain/dictionary: 検索条件用の系統/型候補集約 | ライブラリの選択肢投影 | presentation/features/library/libraryTaxonomy |
| domain/pokemon: 名前連結、かな検索、12件候補制限 | 見せ方・検索候補UI。12件は業務上の登録上限ではない | presentation/features/decks/pokemonViewModel |
| domain/pokemon: 旧1匹の読取、DBフィールドへの変換 | 既存記録の互換DTO写像。React/SDK不要 | application/pokemonRecords |
| domain/calendar: ICSの文字escape/UTF8折返し/Google URL生成、公開予定名 | 外部形式へのserializeと表示文言 | infrastructure/calendarExport、application portで注入 |
| domain/cards: 仮カタログ、表示ラベル、未採用ビルダー用JSON | 現行業務モデルではなく使用停止中の旧UI互換資産 | presentation/features/decks/legacyCards（通常UIへは再導入しない） |
| domainの日本語validation message | ルール違反の識別と画面文言を分離 | domain/violationsは安定code、presentation/violationMessagesが日本語文言 |

無意味なreexportは置かず参照元のimportを変更した。機械的に日本語や純粋関数をすべて排除したわけではない。`スタンダード`/`エクストラ`は保存済み業務分類なのでenvironmentsに残す。A〜Z、代表ポケモン2匹上限/重複禁止/正しいIDと名前、練習時間の前後関係、予定へ私的テーマ/本文/参加者を渡さない明示的whitelist、アンカーとゲーム/視点/ターンの一致はdomainのルールとして残す。画像host/URL/色/badge/HTML/画面ルートはdomainにない。

## 本文とアンカー

旧sceneTextの改行結合は、過去アンカーが保存時に比較した正規文字列を再現するルールとしてdomainに残す。見出しやラベルの描画には使わない。

domainはeditor node treeを解釈せず、文書ID・revision・正規の本文文字列・引用・Unicode位置を使って一致を判定する。本文JSONは既存永続化の互換payloadで、外側のeditorDocumentだけがRichTextNodeとして解釈・旧本文を投影する。元本文・旧項目・旧scene reviewのID/画像pathは書換えない。projectionを新本文として保存したときに旧アンカーを別文章へ誤追従させない既存のrevision/context判定も維持する。

## 安定したURL

画面内部IDもASCIIとし、日本語見出し/ナビはpresentation/routing/routesのlabel表で別管理する。表示名を変更してもURLは変わらない。

| 画面 | hash |
|---|---|
| 座学ライブラリ / 自分の座学 | `#/studies` / `#/my-studies` |
| 新規 / 詳細 / 編集 | `#/studies/new` / `#/studies/<id>` / `#/studies/<id>/edit` |
| デッキ種類一覧 / 新規 / 編集 | `#/deck-types` / `#/deck-types/new` / `#/deck-types/<id>/edit` |
| 練習会一覧 / 新規 / 詳細 / 編集 | `#/practices` / `#/practices/new` / `#/practices/<id>` / `#/practices/<id>/edit` |
| 管理の環境 / メンバー | `#/admin/environments` / `#/admin/members` |

`#/admin`は環境画面へ正規化する。旧日本語/percent-encoded hashは対応画面へreplaceして履歴を増やさない。旧編集/newも対応。未知・不正encoding・path区切りを含むID・未知queryは安全な一覧へ正規化し、外部returnToへ遷移しない。IDはASCII英数字/underscore/hyphenの最大128文字。DBのUUIDは変更しない。hashの検索queryは現時点で採用せず、一覧条件は同一アプリ内のstateとスクロール記憶を維持する。

PCの例は `http://127.0.0.1:5186/#/studies`。Googleの実パス `/auth/callback`、Supabase callback、ブラウザ内のpending invite tokenはルートID変更の対象外。招待情報をhashや予定本文へ埋め込まない。スマホLAN HTTPで実認証できるようになったとは扱わない。

## 再発防止と制限

依存lintに加え、domain内のJSX、browser/editor識別子、エディタnode名、画像URL/色/ICS形式、直接の表示文言付きErrorを拒否する。framework importなしのheading生成も検知する試験と、業務上の日本語分類を許す試験を追加。静的規則は意味を完全判定できないため、新exportの利用者と目的の人によるレビューは必要。表示用label/template/候補制限/formattingはpureでもdomainへ置かない。

検証は型/lint/build、既存本文/アンカー/カレンダー/画像/保存unit、route互換・不正値unit、PC/スマホの旧URL正規化・詳細直リンク・保存編集・未保存/履歴・条件保持、実adapterのPKCE/招待/RLS/Storageで行う。実施結果は作業報告とPRへ記録する。実機スマホは別の確認範囲。

## 実施結果

公開用ソースの型/lint/build、unit24件、依存・意味境界試験2件が成功。browser49導線中48件が成功し、残りの認証エラー戻り先の期待を新しい `#/studies` へ更新して単独再実行し成功（アプリ側の安全条件は変更していない）。本文/旧レビュー/画像snapshot/権限/招待/セッションと320/375/390/430/1440pxの既存導線を含む。旧日本語URL・不正encoding・詳細再読込・dirty履歴はPC/375pxで成功、PC5186も旧URLからASCII正規化しGoogleログイン画面を表示することを確認。新しい375px画面を実見し、6項目ナビとselectの配置を確認した。local HTTP/RLS/Storage/招待競合/失効統合も成功。実機スマホや本人のGoogle画面の代行はしていない。既知のbundle chunkサイズ警告は残る。
