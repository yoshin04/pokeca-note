# 公開セキュリティ診断（2026-12-24、item122）

対象は公開Gitの全取得済みreachable ref、現行ソース、Pages配信物、既存pokecaアプリです。暗号解析、第三者scan、負荷試験、実アカウントなりすましは行いません。実データ変更は行わず、権限試験はローカルのtransaction隔離fixtureを使います。

## 結果と根拠

| 深刻度 | 所見 | 根拠・実証／対応 |
| --- | --- | --- |
| 中・修正 | 画像回収完了後の古い端末下書きによる同ID再作成余地 | 回収receiptは完了時に削除され、INSERTガードはそのreceiptだけを参照していた。恒久ID墓標・削除triggerを追加。回収完了後INSERT拒否のDB試験を追加。過去に完了済みの削除IDは不明。 |
| 低・残存 | signed URLの有効期間 | 発行時RLS後の画像URLは120秒有効。停止・共有解除だけでは即時無効にならない。画像削除まで／期限までの閲覧が残り得る。署名key rotationは行わない。 |
| 情報 | ブラウザ公開keyは秘密ではない | 配信JSのpublishable keyは想定通り。privileged keyパターンなし。公開key単独では匿名資料を取得できなかった。RLSが境界でありkeyを隠す設計ではない。 |
| 情報 | 公開履歴／現在tree | 全取得reachable 477 blobでprivate key・provider token・privileged key・個人パス・私的IP・literal JWTの一致0。env実値はignore、exampleは空値。tree監査とbuild隔離監査を併用。パターン検査は未知形式の秘密・一般文中の個人情報不在の証明ではない。 |
| 情報 | 依存・CI | npm auditは281依存、既知vulnerability 0（実施時点）。CI actionは完全commit SHA固定、contents read、PRコードで第三者actionを動的選択しない。npm lifecycleと外部registryは供給網の残存依存。 |

## 認証・権限・入力

PKCEは既存Supabase SDKを使用し、URL自動session検出を無効化、callbackのcodeを明示交換、成功失敗ともqueryを除去します。OAuth開始URLのoriginとPKCE S256指定を検証し、redirect先は同originの固定callbackです。session復旧はgetUserによる再検証、停止・削除sessionはDBのactive/sessionガードを使います。ローカルDBの匿名・非会員・停止・別owner／別admin、参照共有の練習回別レビュー分離、Storage読取・削除、失効sessionの既存試験を再実行しました。実Google同意と物理端末の往復、provider管理画面の全設定は今回未検証です。

本番Pagesから取得した実配信JSにprivileged keyパターンはなく、匿名のdocuments/profiles/practices/threads/commentsは空、practice_studies/study_deletionsは拒否でした。callbackは200・同path保持で、秘密responseや実レコードは記録しません。CSP・nosniff・frame拒否・no-referrerを確認。匿名の大量列挙や実資料ID探索はしません。

private Storageはdocument ID単位RLSと参照画像判定を使用。所有者以外は孤立画像を読めず、削除RPCはactive owner・revision・共有先一致を要求します。UUIDを知っても他owner削除できません。cookie自動認証ではなくSDKのBearer tokenを要求し、外部originのformだけで削除は成立しません（同origin XSSによるtoken窃取は別リスク）。PostgRESTパラメータ経由でSQLを組み立て、SQL文字列結合による任意入力実行はしません。

本文はTiptapのschemaで表示しReact文字列をescape、任意HTMLの直接挿入をしません。リンクはTiptap既存検証とPages CSP、外部画像はCSPで制限します。保存済みの全実本文や全外部URLを読み出しての検査は実施していません。Storage URL失効120秒とJS bundleサイズ、端末localStorage/sessionに置く認証状態、外部公開ポケモン素材源への依存は残存します。

## 再現手順と制約

`node scripts/audit-reachable-history.mjs`、`npm run audit:public`、`npm audit`、`npm run build:pages`、`npm run audit:pages`、型/lint/unit/architecture、`supabase/tests/*.sql`と削除ブラウザ試験で追試できます。履歴監査は取得ref集合に限り、GitHubの削除済み／到達不能オブジェクトや外部fork・cacheは対象外です。秘密が見つかった場合は値を公開せずprivate経路で種類・場所・失効要否を報告し、削除commitだけで解決とは扱いません。今回秘密rotationや課金・広い権限変更はありません。

参考：[Supabase API keys](https://supabase.com/docs/guides/getting-started/api-keys)、[Storage access control](https://supabase.com/docs/guides/storage/security/access-control)、[signed URLの失効](https://supabase.com/docs/guides/storage/security/signing-keys)。署名URLは期限までポリシー再評価を行わないという公式仕様と、コードの120秒設定を区別しています。

## 最終追試

追加実装を含むreachable508 blobとreachable53 commitのmetadataを再確認し、検査した秘密パターンの一致は0でした。commit identityの非placeholder表記はgeneric bot/noreplyに分類され、メール値をレポートへ転記していません。匿名Storage一覧は200かつ0行、公開Auth設定のGoogle有効をread-onlyで確認しました。追加の隔離ブラウザ試験では、保存本文内のHTML風文字列はescapeされた文字列となり、javascriptプロトコルのlinkにactive hrefは付きませんでした。

追加PR #11の投稿RPCはsecurity invokerで、既存thread/comment RLS・アンカーtriggerを再利用します。匿名executeなし・authenticated executeのみであり、別資料アンカー・別練習回投稿/読取・停止者・匿名の拒否、旧固定版の権限保持、初回投稿のatomicityと同一request再送の一意性をSQLで検証しています。[追加仕様](selected-text-review.md)を参照してください。
