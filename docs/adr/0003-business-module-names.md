# ADR 0003: 業務概念によるdomainモジュール

状態: 採用。変更前headは2b9145d。`domain/domain.ts`という層名の総集約と、domainに置かれた汎用DBレコード型を解消する。旧ファイルや集約barrelは残さない。

## exportと参照の確認に基づく配置

| 変更前 | 現在 | 理由 |
|---|---|---|
| domain/domain.tsのRow | application/records/stored-record.tsのStoredRecord | repository結果と旧metadataの互換DTO。業務entityでも画面modelでもなくdomainへ逆依存させない |
| Anchor、anchorValid、makeAnchor | domain/studies/review-anchor.ts | 文書/revision/Unicode位置/引用によるレビュー対象の同一性 |
| Scene、sceneText、sceneContext、sceneBoundary | 同じreview-anchor.ts | 旧場面アンカーとゲーム/視点/ターンの同一性。関連するレビュー規則としてまとめ過剰分割しない |
| marksとenvironments.tsのformatOf | domain/regulations/regulation.ts | A〜Zと保存済み対戦形式の分類は同じレギュレーション概念 |
| domain/pokemon.ts | domain/decks/representative-pokemon.ts | デッキ種類の代表ポケモンという役割を名前に含め、上限/重複/識別条件を保持 |
| domain/practices.ts | domain/practices/practice.ts | 練習日時と予定へ公開できる情報のwhitelist |
| domain/violations.ts | domain/shared/rule-violation.ts | 複数業務で共有する最小の安定したルール違反コード。表示文言は含まない |

SceneReviewTargetはDBのscene_id/scene_contextカラムを持つ汎用行ではなく、sceneId/contextというレビュー参照の値を受ける。既存DBや保存payloadを書き換えず、永続化との写像は外側の責任。StoredRecordは互換性のための緩いDTOであり、今後の業務entityをここへ集約しない。formatOfも保存行型に依存せず、未知入力から既存形式を分類する条件を維持する。

## entity/value/ruleとテスト

レビュー対象の値と一致規則を同じモジュールへ置き、利用者は必要な定義を直接importする。型だけを集めるtypes.ts/models.tsやdomain/index.tsを作らない。レビュー不変条件はstudies/review-anchor.test.ts、マークと過去環境保持はregulations/regulation.test.tsへ移動。外部カレンダー書式・日時・非公開テーマ除外の試験はinfrastructure/calendarExport.test.tsに分け、旧documentSafetyという横断的なテスト集約もなくす。既存24件の条件を削除・緩和していない。

## 他レイヤの軽い点検

application/studiesは保存・共有・失敗回収のuse case、pokemonRecordsは互換DTO写像、infrastructureのauth/images/repositoryは接続技術ごとのadapterであり、layer名を持つ万能ファイルはない。application/ports.tsは小さな接続契約とcomposition用AppServicesの集合（業務処理なし）、app/runtimeは注入する構成専用として維持する。presentation/Appはshell/route分岐、shared/ui/Controlsは小さなnative汎用UIの集合。これらを今回のためだけに1型1ファイルへ分割しない。

## 依存と再発防止

lintはdomainの外側依存/UI構造/汎用Row・StoredRecord持込を拒否。test:architectureへproduction module graph検査を追加し、import/export/inline type import/dynamic importを解決して循環を検査する。domain配下のdomain.ts/types.ts/models.ts/index.tsという曖昧な総集約名も拒否する。ファイル名検査だけでentityの適切さは判定できないため、exportの目的・参照元・DBとの境界をレビューする。

DB/schema/認証/権限/画像path/アンカーの保存値は変えない。ASCIIルートと旧日本語互換、実Auth起動も維持する。layer名集約を他の名前の巨大集約へ移す変更ではない。

## 残る制約と実施結果

StoredRecordは旧metadata互換の緩いDTOであり、すべての永続化形状が厳密な業務entityになったわけではない。portsのAppServicesはcomposition用の広い契約で、画面別の狭い契約へさらに分離する余地がある。useAppControllerには横断画面状態が残る。今回の業務名整理だけでこれらも完全解消したとは扱わず、型ごとの過剰分割は避けた。

型/lint/build、既存unit24件（10ファイルへ責務別再配置）、境界試験2件、production49 moduleの循環・曖昧な総集約名検査が成功。PC/375pxのASCII/旧URL互換・本文保存再読込・旧本文/場面アンカー・共有画像独立copy・元資料削除・実DBの代表2匹保存の関係browser10件が成功。DB/schemaと実Auth設定を変更していないため、既に成功した全RLS試験の無関係な再実行はしていない。実機スマホ未確認、buildの既知chunkサイズ警告は残る。
