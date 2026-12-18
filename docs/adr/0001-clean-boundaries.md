# ADR 0001: portsとcomposition rootによる責務分離

状態: 採用。本人の保守性改善依頼による。新フレームワークやDB変更は行わない。

## 背景

変更前headは806855e。main.tsx 1,631行で認証・画面・画像操作が集中し、data.ts 507行でdemoと実DBを分岐していた。本文・画像・権限にまたがる修正で影響範囲が見えにくく、UI試験なしでは保存層を差し替えられなかった。

## 決定

domain/application/infrastructure/presentation/shared/ui/appに分離。pure ruleを内側へ、実接続とbrowser保存をadapterへ移す。初期化はapp/runtimeに限定し、Repository/ImageStore/Authentication portsをProviderで注入する。study保存・共有・回収は複数portsを調整するapplication use case、単純なCRUDはportsをそのまま使う。共有UIと業務UIを別配置にする。画面別pageにフォーム/一覧を移し、Appはshellとroute分岐、controllerは画面状態の連携を担当する。

## 採用しないもの

機能ごとの無意味なinterface/同名pass-throughの量産、汎用utilsへの業務集約、別の状態管理/routerフレームワーク、DB schemaの変更、権限チェックのフロントへの移転は行わない。

## 互換性と残る制約

データ形式・localStorageキー・公開API/RPC・private画像保存とsnapshot手順・過去アンカーは維持する。Rowは動的な旧metadataの互換DTOであり、すべての永続化形状を厳密なentityへ再定義する変更ではない。controllerには画面横断状態が残るが、SDKと保存実装は含めない。CSSの全面再設計はせずnative DOMを保つ。Googleの実ユーザー認証・クラウドadmin・envは触らず、回帰試験はローカル試験ユーザーで行う。

## 検証

依存方向はESLintで強制。domain既存試験に加え、mock repositoryを用いた過去構築snapshotの保持、画像コピー失敗時の非公開/cancel、回収失敗時の明示エラーをapplicationで試験。ローカルHTTP/RLS/Storage/招待/失効統合を維持する。PC/スマホの保存・再編集・レビュー・辞書条件・戻る進む・選択値サイズは既存browser回帰で確認する。実施結果はPR説明へ記録し、実機スマホの実施とは区別する。

最終結果：公開用ソースの型検査/lint/依存境界試験/unit22件/build成功。既存browser44件成功、追加route排他2件はaccessible nameの試験修正後に成功し、関連module移動後には画像/route/Google開始/実ローカルPKCEの8件を再実行して全成功。viewportは320/375/390/430/1440px、PC/375pxのスクリーンショットを実見し、フォームと一覧の分離・native selectとボタン配置を確認。local-integrationとmembership-integrationのHTTP/RLS/Storage/snapshot/招待競合/失効も成功。公開画像は追加していない。buildには従来同様500kB超chunk警告が残る。実機スマホ試験や本人Google画面の代行はしていない。クラウドのDB/schema/会員/envは変更していない。

追記: editor構造を独自型へ変えるだけではdomain分離にならないため、意味上の再監査で表示投影/書式を移動した。[ADR 0002](0002-domain-meaning-and-routes.md) が本文形式・表示モデル・URLの境界を補足し、旧記述より優先する。
