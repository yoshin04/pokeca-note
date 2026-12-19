# デッキ種類のレギュレーション

デッキ種類の登録・編集で、環境設定に登録された名称からレギュレーションを選択します。新規の初期値は `settings.environment_id` の現行環境で、本人が別の登録済み環境へ変更できます。一覧と編集画面には名称・形式・有効マークを表示します。未設定の旧データは「レギュレーション未設定」と表示し、編集保存時に選択します。

Hレギュは本人指定の既存定義（スタンダード、有効H/I/J、最新J）です。「Hだけ使用可」「最新H」という意味には変更しません。エクストラは既存の標準マーク制限なしという定義を使います。公式の現在値やカードの使用可否を判定する機能ではありません。

選択肢は管理者の環境設定で追加します。マークは既存のA〜Zの定義を再利用し、デッキ画面で未登録の環境を作ったり、開始マークから3文字を推測したりしません。環境を変更するときは既存環境を複製して新しい環境を追加し、必要に応じて現行へ指定します。過去環境も選択肢に残ります。

## データと互換性

`deck_types.environment_id` は既存 `environments.id` へのnullable外部キーです。新規INSERTで省略した場合はDB triggerが現行を設定し、現行がなければ保存を拒否します。編集RPCは環境を明示したときだけ更新し、旧クライアントの省略は保存済み値を保持します。明示nullと不明な環境IDは拒否します。既存の本人所有・共通種類の管理者編集・承認済み会員・失効セッションの権限境界を維持します。

schema migrationは列・初期値trigger・既存RPCへの追加だけで、既存行の一括初期化は含めません。座学の本文・metadata・固定共有版、旧deck、Storage、会員、Auth設定は更新しません。座学自身の対象環境とデッキ種類の環境は別の値です。種類を編集しても、過去の固定共有版の保存内容を更新しません。新たに座学で種類を選んで保存するときは選択時の環境IDも記録し、座学一覧・詳細でその保存値から名称を表示します。過去descriptorへ現在のマスター環境を推測補完せず、環境が記録されていないものは未設定表示を維持します。デモの旧種類にも無条件のH推測は行いません。

## 既存クラウドへの運用移行

今回の対象は既存の専用pokecaプロジェクトです。ref・ID集合・行データを公開履歴に残さず、既存cloud envとプロジェクト一覧のref/name照合で対象を確認しました。最初の集計監査は16件、その後の監査で17件となり、本人の「現在登録済みはすべてH」の指示に従って、その時点の17件のID集合を非公開一時領域へ固定しました。以降に追加されたIDは対象外です。

適用前は環境0件、現行pointer未設定でした。本人承認の範囲でH環境1件と現行pointerを初期設定しました。開始日は設定を追加した日付であり、公式の適用開始日を推測したものではありません。エクストラ環境や別の環境を勝手にseedしていません。

手順：

1. 信頼した読み取り接続で対象ref、schema、migration履歴、RPC、RLS、環境と現行pointer、対象行を監査する。既存環境の意味に曖昧さがあれば停止する。対象IDを私的な領域に固定し、更新前のenvironment_idを保管する。
2. [追加schema](../supabase/migrations/202612200001_deck_type_environment.sql)だけを適用対象としてレビューする。既存cloudには独立したbaseline履歴があるため、過去migration一式のpush・reset・history repair・seedは行わない。
3. 同じtransaction内で `lock_timeout` / `statement_timeout` を設定し、環境・settings・deck_typesをlockする。私的temp table `deck_type_environment_targets(id uuid primary key)` に固定ID集合を投入し、`SET LOCAL pokeca.expected_target_count` に監査件数を設定する。
4. [運用SQL](../supabase/operations/backfill-deck-type-environment.sql)を実行する。H環境が複数なら停止。不足していて他の環境や現行設定が作られていた場合も停止する。承認された完全未設定状態だけHを追加し、既存Hが1件なら再利用する。他の現行pointerを上書きしない。
5. 固定集合の未設定行だけHへ更新する。設定済み行と対象外IDは変更しない。対象行が削除されていたら件数不一致で停止する。schema・運用設定・migration履歴を同一transactionで確定し、PostgREST schema reloadを通知する。
6. 更新件数、Hの定義、現行pointer、対象外行、DB/RPC権限、固定共有を含む座学と旧deckの不変を確認する。ID集合・credential・dump・本人データはPRへ添付しない。

クラウドでtransactionをrollbackするリハーサル後に適用しました。固定17件を更新、H環境1件・現行設定1件となりました。適用直前までにさらに増えた1件は集合外のため未設定を維持しました。この行は編集時に本人が環境を選択できます。適用前後で全座学（固定共有含む）と旧deckの内容digestが一致しました。schema適用以降の新規INSERTは現行環境を初期値にします。

クラウドで同じ集合の再実行も行い、H環境1件・対象17件の割当・対象外1件の未設定が維持されることを確認しました。再実行は同じ私的ID集合を使用します。設定済みを更新せずH環境も重複生成しません。対象一覧を適用時の全件SELECTで作り直さないでください。既存値を変更する編集は移行とは別の本人操作です。

## rollback

UIだけを戻す場合は既知の正常Pages配信へ戻します。追加列は残し、旧クライアントのINSERTは現行初期値、環境省略の編集RPCは保存済み値を維持できます。

DBを戻す必要がある場合は私的な移行記録を再監査し、今回設定した値から本人が変更していない固定対象の行だけをtransaction内で元の値へ戻します。新規登録やその後の編集を巻き戻しません。H環境・現行pointer・外部キー列は参照ができた時点で一括削除しません。DB rollbackをPages rollbackと連動した自動処理にはしていません。

## 検証

ローカルDBの権限・互換性試験131件とschema lintが成功しました。`node scripts/test-deck-type-backfill.mjs` はローカルDockerのfixture transactionで10条件（未設定限定、既存extra維持、対象外除外、再実行時の環境重複なし、H維持、座学不変、現行競合・H曖昧時の停止と非上書き）を確認してrollbackします。

`POKECA_UI_URL=<DEMO_ORIGIN> npx playwright test tests/deck-types.spec.ts` と `POKECA_TEST_REMOTE_SPRITES=1 npx playwright test tests/supabase.spec.ts --grep 'deck regulation|real DB mega' --workers=1` でPC/SPの保存再編集とDB往復を確認します。実機のOS選択画面・本人Googleアカウントの操作とは区別します。

今回の実行結果：デモPC/SPの登録・編集・座学選択と選択dialog回帰10件、ローカル実DBのレギュレーション/メガ保存再編集4件が成功しました。公開buildのpreviewではAuth/callback/権限表示と実外部CSV/PNGを使うPC/SP試験9件が成功しました。unit32件、型・lint・依存境界・標準/公開buildの設定隔離・source/dist監査も確認しています。クラウドの匿名読取りはデッキ種類/座学/プロフィール/練習で拒否または空配列、匿名編集RPCは拒否でした。

本番PagesにはCI成功の `8dbef4c` を配信し、公開URLでも上記9件とレギュレーション初期値の保存・有効HIJ表示を確認しました。配信ID、正確なcommit、公開監査とrollbackは[公開記録](production-deployment.md)を参照してください。
