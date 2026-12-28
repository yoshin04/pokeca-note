# 日次収集とURL補助（item155）

## 範囲

通常は日次で公開大会ページを発見し、検証できた正常結果だけ自動登録する。管理者は例外を確認する。補助のURL取得予約/再予約は次回定期更新で候補保存までを処理し、「確認して登録」まで公開集計を変更しない。CSVは保守用の開閉欄に残し、通常運用で作成を要求しない。

本番適用は独立技術/UI確認と固定head両CI成功を条件として本人承認済み。適用・配信・初回実行の完了はPRと運用報告へ記録する。架空demoは端末内保存/connect-src noneを維持し、全Functions routeを除外する。接続版の未設定/未適用を架空値へ置き換えない。

## 架構

```mermaid
flowchart LR
  A[管理者UI] -->|同一origin Bearer| P[Pages 薄いAPI]
  P -->|live admin確認/予約| D[Supabase run/候補/予算]
  G[公開repo 標準Actions runner] -->|日次発見後に予約を処理| D
  C[日次06:17 JST] --> G
  G -->|service専用lease/予算| D
  G -->|固定HTTPS先のみ| S[公開feed/大会ページ]
  G -->|正常だけ既存transaction| F[確定済み公開事実]
  D -->|例外候補| A
  A -->|明示確認transaction| F
```

Pagesは正確な `/api/metagame/collection` だけをFunctionsへ追加し、通常画面/静的assetでFunctionsを呼ばない。HTML解析をFunctionsへ持ち込まない。2026-12-28確認のWorkers FreeはHTTPあたりCPU10ms/account共有100,000 requests/dayで、Functionsも同枠。大きいHTML解析は既存公開GitHub repoの固定ubuntu標準runnerへ分ける。公開repo標準runnerのcomputeは現行資料で無料だが、契約/残量/将来条件は保証しない。private repoでは取得前の可視性preflightで停止し、大型runner/artifact upload/追加cache/課金設定変更なし。

根拠: [Pages pricing](https://developers.cloudflare.com/pages/functions/pricing/)、[Workers limits](https://developers.cloudflare.com/workers/platform/limits/)、[Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions)。

## 取得条件の証拠と判断境界

- [book robots](https://pokecabook.com/robots.txt): 全agentの検索URL `/?s=*` / `/*/?s=*` をDisallow。対象feed・数字archiveへの禁止は今回見当たらない。
- [meshi robots](https://pokekameshi.com/robots.txt): wp-adminをDisallow、admin-ajaxの例外とSitemap記載。対象feed・cityleague記事への禁止は今回見当たらない。Sitemapを無制限巡回しない。
- [book policy](https://pokecabook.com/privacy-policy)・[meshi policy](https://pokekameshi.com/privacy-policy/): privacy/広告/免責等の公開記載を確認し、対象事実の低頻度取得について具体的な自動取得禁止条項は今回発見していない。明示許諾文の不在だけで独自の許可取得必須条件にしない。個人利用/robotsを転載や大量取得の許諾とも見なさない。
- [公式「サイトのご利用」](https://www.pokemon-card.com/policy.html)の著作権欄には、コンテンツdataのコピー/複製/電送/配布や別の公衆ネットワーク利用を制限する広い記載がある。cardID/枚数等の事実への適用範囲は法的に断定せず、公式60枚の定期取得は初版runtimeで停止。既に少数確認した1ページのoffline parser検証だけに留め、画像/本文/JSを転載・実行しない。カード取得有効化は別判断。

robotsは各run・hostの最初に再取得し、agent/最長一致/Allow・Disallowを判定する。404は規則なし。拒否/認証/CAPTCHA/redirect/内部IP等は当該sourceのrunを停止し、別UA/資格情報/代理サイトで回避しない。`COLLECTION_DISABLED_SOURCES` でsource単位停止可能。他sourceと前回成功値は保持する。具体的な規約変更や曖昧条項はURLと適用範囲を報告して判断する。

## 抽出と来歴

各feed1ページ・最大3MB/20候補。公開記事リンクと日付だけを残し、feed同梱本文/選手名/個人投稿/画像を保存しない。大会を公式event結果リンクで区切り、公式deckIDと明示順位を抽出。同率1/2/4/8/16のTop16分布・16 unique deckID・日付・分類を検証する。slot順を順位に置き換えない。event内result keyは `deck-<公式deckID>`。

同一event/deckID/順位が一致した出典だけを統合。片方に分類がない場合は他方の明示分類を使い、カード画像/構築から推測しない。両方にある分類や順位が違えば要確認。分類rawはsourceの可視labelを空白整形して保持し、bookの分類なし順位captionも元の記載として区別する。alias/型を勝手に生成しない。

[公式regulation](https://www.pokemon-card.com/rules/regulation/) と [変更告知](https://www.pokemon-card.com/info/005262.html) の2026-01-23からの公表基準（スタンダード/H以降）をversioned ruleで保持。新しい変更が公表されたら適用日でruleを更新し、境界を混ぜない。既知の対象外形式/以前の規則/不明構造は登録不可。将来の変更を予測する機能ではなく保守対象。

分割は同じ記事の数字1〜8だけ。日本時間の当日と過去3日を再走査し、遅延掲載を回収する。期間内の既知成功URLも最大12件再取得し、直近の上限/一時失敗URLを優先枠で再走査して後回しのページを回収する。1runは最大12記事/40大会で、上限は未取得理由を残し全大会網羅と称さない。不足/衝突/未知構造を正常扱いせず、カード未取得を不採用0へ変換しない。

少数実adapter照合（2026-12-28）: safe-fetchでbook363653とmeshi20261227の2記事を取得。book22大会/meshi初頁5大会＋4分割先を検出。札幌1170207/郡山1170203は各16件のdeckID・同率順位が一致し、64観測を32結果へ統合可能。bookは分類なし、meshiは各16件分類あり。公式1HTMLのoffline解析は29種類/60枚を検証したが、runtimeの許諾判断に流用しない。

## SSRF・予算・権限

- 同一origin POST/Bearer必須。DBのlive active admin RPCで権限確認し、任意server-fetch APIを公開しない。Pagesは予約だけを保存し、GitHub資格情報を持たない。
- HTTPS固定host/path、port/資格情報/query/hash/encoded path/正規化差分を拒否。IP直書き/別host/redirect追従不可。TLS検証を外さず、接続時DNSをpublic IPv4へ検証・pin。private/loopback/link-local/shared/reserved/multicast/IPv6を返さない。Cookie/Authorization/Refererや環境credentialを取得先へ転送しない。
- 1request8秒/3MB（robots64KB）、1run30request/合計15MB・12記事・40大会、全run40request/UTC日。取得前のDB原子的予算予約と最低1秒間隔が必須。失敗や上限を0件登録成功と呼ばない。
- 管理者予約は5回/UTC日・最低30秒間隔、request UUID再送は同じrun。同じ未処理URLの別requestも同じ予約へ集約し、requestと元URL/retry/処理先のaliasを原子的に保持する。処理完了後も同request再送は同run、URL/retry変更は拒否。aliasも5回/日予算に含める。予約TTL48時間、worker12分lease（期限切れは新tokenで再取得）、Actions concurrency1・timeout10分。期限切れ/別leaseを書込拒否。browserへlease/secret/request_key/会員IDを返さない。
- 新6tableは会員raw読書き不可。adminの状態/確認RPCとservice専用claim/consume/storeを分離。候補は公開集計と別。正常だけ既存transaction engineへ、schedulerはactor_kind=collector/created_by=nullとし会員をなりすまさない。通常importのlive admin wrapperと既存Auth/role/本文/画像は維持。
- 確認直前も衝突を再検証。同内容は既登録、観測出典/構築の補完は既存engineのunion、矛盾は上書きしない。候補閲覧APIはカード配列を送らず取得件数と差の要約を返す。既存解析RPCの直近256大会上限は変更せず、到達時は集計不可/欠損と差分抑制で明示する。収集履歴はDBへ保持し、6週/28日を常に全大会で表示できる保証はしない。大会数増加時のserver集計/ページングは別の保守課題。

## 本番有効化（別承認）と運用費用

対象ref/historyを監査し、004 migrationのrollback予行・既存fingerprint・権限確認後に適用する。適用前には以下の監査を行う。

Pages server env: `COLLECTION_SUPABASE_URL` / `COLLECTION_PUBLISHABLE_KEY` / `METAGAME_COLLECTION_ENABLED`。新しいGitHub tokenは不要。client buildへserver設定を渡さない。
Actions Secrets: `COLLECTION_SUPABASE_URL` / `COLLECTION_SERVICE_KEY`。Variables: `METAGAME_COLLECTION_ENABLED` / 必要時の `COLLECTION_DISABLED_SOURCES`。service keyは対象専用projectだけ、PR/forkやbrowserへ渡さない。

日次discoveryの後に最大5件の予約を順次処理する。短周期cron/PagesからのGitHub起動は行わない。管理者開発操作は既存workflow_dispatchで補助可能。予算不足の未処理予約は保持し、TTL超過は実行せず期限切れを表示する。

global variable未設定では収集jobを実行しない。承認後に設定する。cronは21:17 UTC（翌06:17 JST）。[GitHub schedule](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule) は遅延/欠落やpublic repo60日無活動時の停止があり、厳密な定時保証ではない。実worker heartbeatがない間に自動運用/次回予定を捏造しない。

clean main・同SHA両CI・production guard・API route限定・Functions bundle監査後に既存Pagesへ配信。source条件/markup/公式ルール変更、分類衝突と予算/実行停止の確認は管理コストとして残る。通常の日次取得に人のCSV作成は不要。

rollbackは先に自動変数/API実行を停止し、新main/CI/guardでUI停止/修正を配信。追加run/候補/事実/履歴を削除せず、既存資料/Authを復旧目的で書き戻さない。旧import wrapperと解析画面は追加schemaと互換を保つ。

## UI受入と区別する未検証

UI担当事前設計: 管理者「データ更新」1パネル、状態/成功日時/例外を先にし、設定/URL/CSVは開閉欄。取得/登録、登録/既登録/要確認/未取得を区別。選択大会だけ明示登録、未取得カードは不採用0にしない。失敗時も成功値/URL/候補/選択を保持、会員へ管理metadataを漏らさない。SP単列/PC2列、主要48px目安、長名/URL、keyboard/focus/戻るを確認する。

最終head/CI/技術・UI独立review/guard previewと実見はPRと作業報告へ記録。本番実取得・実会員認証通し・物理OS/実支援技術・無料枠残量は今回未検証。架空UIやserver隔離試験を本番稼働成功と称しない。

## 初回運用で確認したcanonicalと上限

初回実取得は40大会/640結果（2026-12-26〜27）を登録し、book feedの301と40大会上限を「一部完了」と記録した。`https://pokecabook.com/feed/` の公開Locationは同じHTTPS/hostの `/feed`。以後は固定canonical `https://pokecabook.com/feed` を直接要求し、任意redirect追従や拒否回避は行わない。旧末尾slash URLは履歴の再予約元を識別するためにだけ認識し、discoveryは固定canonicalを使う。

40大会を超えた場合はglobalな `event_limit` と未処理大会数 `omittedEvents` を履歴へ残し、特定providerの失敗と誤認させない。各providerの最初の記事をpaginationより先に1回ずつ処理し、一方だけで共有記事枠を使い切らない。未収集正常/要確認/既登録正常の3カテゴリへround-robinで枠を配り、各カテゴリ内は候補の最終処理時刻が古い順とする（未処理を先、同時刻は出典数/古い大会日/IDで安定化）。`202612280005_collection_progress.sql` は既存候補履歴からこの時刻をworkerへ返すだけで、事実や権限を変更しない。常に同じ先頭40大会を処理する方式ではない。隔離回帰で60大会→初回40→再走査で新20（計60）、既知正常40+未知欠損1の要確認到達、正常未知/未解決/既知各45の混在を履歴付き4回で全135件へ進めることを確認した。直近3日前までの再走査、記事/bytes/日次request上限があるため、全大会回収や期間を越えた遅延掲載の回収は保証せず、未収集を0件や全件取得と扱わない。

Pagesの初回API503は実project互換日2026-12-19とbundle監査日2026-12-28の不一致だった。[Workers Request](https://developers.cloudflare.com/workers/runtime-apis/request/) は `redirect: "error"` の既定対応を2026-12-22以降としている。production/preview互換日を2026-12-28へ揃え、他binding/設定不変を照合して同mainをguard再配信し、実APIの権限拒否を確認した。将来の配信でもbundle監査と実runtime互換日の一致を確認し、redirect拒否を緩めて対処しない。
