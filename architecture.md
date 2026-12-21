# Architecture

このアプリは、外側の接続技術を内側の業務ルールへ依存させる構成です。初期実装の1,631行のmainと507行のdataを分割し、画面からSupabase/ブラウザ保存の直接呼出しを除きました。DBのRLS/RPCが最終的な認可境界であり、フロントの分割で代替しません。

```mermaid
flowchart TD
  Root[app/runtime: composition root] --> Infra[infrastructure: Supabase / demo / auth / images]
  Root --> UseCases[application: study use cases / ports]
  Root --> Context[presentation: ServicesContext]
  Pages[presentation: pages / features / hooks / routing] --> Context
  Pages --> UI[shared/ui: native controls]
  Pages --> Domain[domain: pure business values and rules]
  UseCases --> Domain
  Infra --> UseCases
  Infra --> Domain
```

## 配置と責務

| 配置 | 責務 | 依存できないもの |
|---|---|---|
| `src/domain` | アンカーの一致・破損判定、過去本文互換、環境/デッキ種類/ポケモンの不変条件、予定公開情報の制限 | React、Tiptap、Supabase、ブラウザ保存、外側の層 |
| `src/application` | Repository/ImageStore/Authentication portsとDTO、座学保存・原本参照共有・非公開複製・DB先行削除と画像回収の手順 | SDK、React、環境変数、外側の層 |
| `src/infrastructure` | demoRepository（既存localStorageキー互換）、supabaseRepository（REST/RPC）、Google PKCE/session/invite状態、非公開画像 | presentation、app |
| `src/presentation/pages` | 一覧・詳細・編集・練習会・環境の画面と入力処理 | Supabase SDK、infrastructure、直接localStorage/sessionStorage |
| `src/presentation/features` | DeckDisplay/DeckTypePicker、ReviewPanel、メンバー、環境、エディタ画像等の業務UI | SDK・接続先設定 |
| `src/presentation/hooks` / `routing` | 画面状態、許可されたデータの再取得、エディタ/URL同期、dirty guard・戻る進む | 永続化の実装 |
| `src/shared/ui` | Button/Input/Select/Textarea/Dialog/Badge/Field、native props/refとa11y | 業務型・repository・feature |
| `src/app/runtime.ts` | 実行モードを明示選択しadapterとuse casesを生成、Providerへ注入 | ユーザー入力による特権モード切替 |
| `src/main.tsx` | ReactをmountしProviderとAppを接続 | 画面・保存手順の実装 |

`ServicesContext`はapplication portsの型を受けるpresentation側の入口です。runtimeで具体adapterを選び、画面は`useServices()`で受け取ります。実Supabase設定不備でdemoへ自動fallbackせず、保存時にも接続エラーを維持します。テストは同じportsへin-memory mockを注入できます。

## 保存と共有の例

`StudyPage → saveStudy → Repository + ImageStore → Supabase RPC/Storage`。
座学はまず本人だけの保存先を確定し、旧構築画像を資料固有の場所へコピーしてから保存します。既存の構築snapshotは再取得しないので、元の変更で過去記録を上書きしません。新規練習共有はpractice_studies関連の作成のみで原本・画像を複製しません。非公開複製はbegin/copy/finish、失敗時remove/cancelを維持します。原本削除はDB削除と回収記録を先に確定し、画像回収失敗を再試行可能にします。[ADR 0004](docs/adr/0004-reference-practice-sharing.md)を参照してください。単なるCRUDのために同名のpass-through use caseは増やしません。

汎用の保存行はapplication/records/stored-record.tsのStoredRecordとして外側へ置き、domainは参照しません。本文JSONのRichTextNode構造・見出し・テンプレートはpresentation/features/studies/editorDocumentで扱い、domainは本文文字列に対するアンカー一致を判定します。独自の型名へ変えただけでeditor構造をdomainへ残すことはしません。schemaとRLS、Auth UUID、Storage path、アンカーのrevision/quote/context、既存localStorageキーは変更しません。カードビルダーは通常UIへ復活させません。

## 汎用UI

Buttonはvariant/sizeとnative disabled/type/aria/refを保持、Input/Textareaはnative props/refとinvalid、Selectはnative操作と長い選択値の補助表示を維持。Fieldはlabel/error/id/aria-describedbyの関連を提供します。Dialogはnative dialogとrefでshowModal/close/focus管理を呼出側へ渡します。汎用UIは業務用語を含みません。既存CSSのselect 52px・文字16px・focus・44px以上のタップ領域とwrapを維持し、変換後も実DOMはnative要素です。

## 検証と変更規約

`npm run lint`にarchitecture/boundariesを組込み、domain/applicationの外部package依存、内→外のimport、presentationのSDK/直接保存を拒否します。domain/applicationのテストはVitestのみ例外。import/export/dynamic importを検査します。`main`とcomposition rootだけが実装を組み立てます。

変更前の公開head: `806855eef0112457bfb7686161421ac93781d4ae`。通常追加commitでレビューし、公開履歴は書き換えません。今回の判断と検証は[ADR](docs/adr/0001-clean-boundaries.md)、[開発規約](CONTRIBUTING.md)を参照してください。

## domainの意味上の境界とURL

importに加えてexportの利用者と目的を確認します。表示名/候補制限/ラベル連結/HTML/editor node/文言付きエラー/外部予定形式はpureでもdomainへ置きません。業務上の分類・上限・重複・revisionと引用の一致・公開情報whitelistはdomainに残します。具体的移動一覧とASCII routeスキームは [ADR 0002](docs/adr/0002-domain-meaning-and-routes.md) を参照してください。

ページの内部IDとURLはASCII、日本語表示はpresentation/routing/routesのlabel表です。`#/studies`、`#/my-studies`、`#/deck-types`、`#/practices`、`#/admin/environments`を使用し、旧日本語hashはreplace互換遷移します。Googleの実パス/auth/callbackは維持します。

## 業務概念によるモジュール名

`domain/domain.ts`と互換reexportはありません。domainの現在の構成は次の通りです。値と関連ルールを同じ業務モジュールに置きます。

```text
domain/
  studies/review-anchor.ts
  decks/representative-pokemon.ts
  practices/practice.ts
  regulations/regulation.ts
  shared/rule-violation.ts
application/records/stored-record.ts  # repository互換DTO、domainの外側
```

移動表・テスト配置・他レイヤ点検は [ADR 0003](docs/adr/0003-business-module-names.md) を参照してください。`npm run test:architecture`は境界ルール試験とproduction moduleの循環/曖昧な集約名を検査します。

## 明示保存と端末下書き

入力の暗黙submitはshared/uiのFormで防ぎ、Buttonの既定はtype=buttonです。操作の同期ロックと状態はcontroller、座学固有の保存要求・画像のローカル選択はpresentationで管理します。DraftStore portをruntimeから注入し、IndexedDBの実装はinfrastructureへ置きます。保存は安定作成IDとDB/RPCの行ロック・要求IDで再送を処理し、非公開の画像準備記録を本文確定時に同じtransactionで確定します。[入力・画像・失敗回復の設計と検証](docs/explicit-save.md)を参照してください。
