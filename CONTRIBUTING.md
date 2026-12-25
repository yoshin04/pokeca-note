# 開発規約

変更の完了条件には、必要なdocsの更新を含めます。挙動・設定・権限・運用を変える場合は、変更内容と理由、手順、検証結果と範囲、既知制限を説明し、READMEから関連ガイドへ到達できるようにしてください。文書の試験結果は実施した範囲に限定します。

環境固有のref、Auth UUID、氏名、メール、秘密、ログ、スクリーンショット、DB dumpは公開文書や履歴へ追加せず、空値またはplaceholderを使います。デモ・ローカル実Auth・クラウド実Authを区別し、権限を弱めて試験を通さないでください。

DB変更前に対象と既存schema/data/migration履歴を確認し、既存データを非破壊で扱います。初期管理者設定は[専用手順](docs/cloud-admin-operations.md)に従い本人の明示承認とAuth照合を必要とします。

構成変更は [architecture](architecture.md) と [ADR 0001](docs/adr/0001-clean-boundaries.md) に従います。domain/applicationへReact・SDKを持ち込まず、UIから直接SupabaseやlocalStorageを操作せず、app/runtimeでportsへ注入します。汎用UIはshared/ui、業務UIはfeature側へ置きます。変更後はlintの依存境界、domain/use case unit、変更に関係するadapter統合とPC/スマホ導線を検証し、結果と既知制限をdocsへ記録してください。

新しいdomain exportはimportだけでなく用途をレビューします。画面向けlabel/template/badge/画像URL/エディタnode/表示用整形/候補数制限/日本語validation文言はpresentationまたは適切な外側adapterへ置き、業務コードによる違反と不変条件をdomainへ残します。UI用の独自型を定義しただけでdomain純粋と扱いません。ルートIDはpresentationのASCII定義を使い表示名をURLへ連結しません。[ADR 0002](docs/adr/0002-domain-meaning-and-routes.md) の分類と互換試験を変更時に見直してください。

domainのファイル名は業務概念と責務を示し、domain.ts/types.ts/models.ts/index.tsという総集約を作りません。値と関連不変条件は自然な単位でまとめ、汎用DB行/画面DTOをdomainへ持ち込まず、exportの参照元も確認します。命名変更は[ADR 0003](docs/adr/0003-business-module-names.md)に従い、循環をtest:architectureで検証してください。

未merge PRはpreview専用とし、本番はmerge済みmainの同一完全SHAでsource・隔離DB両CI成功後だけ配信します。公開Git内の `npm run deploy:production` を使い、clean/main/origin/head/CI/build監査の検証を省略しません。外側の旧source/envを公開Gitへ同期・追加しません。過去の配信記録は残し、古い未merge配信を現行手順として復活させません。配信記録だけの未merge PRは増やさず、実配信SHA・CI・deployment ID・byte/headers/callback・fixture回帰・rollback・未検証範囲は実施報告に残します。
