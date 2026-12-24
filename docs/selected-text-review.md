# 文章選択からのレビュー（item123）

座学の読む画面で本文を選ぶと、近くに「選択範囲にコメント」が表示されます。操作すると引用と位置・版を保持してコメント欄へ移動します。キーボードは本文選択後 Alt+Shift+M、従来の「選択を引用」も使えます。引用箇所へ移動ボタンは本文をハイライトしてスクロールします。取消は入力と引用を消去し、投稿ボタンを押すまで保存しません。コメント欄のEnterは改行、IME確定は投稿になりません。失敗時は入力・引用・共有先を保持します。

同一文が複数箇所にあっても、選択時の本文全体・Unicodeコードポイントのfrom/to・quote・資料ID・revisionを保存します。TiptapのUTF-16位置の変換はpresentation境界に置き、domainにUI/editor依存を入れません。複数block、改行、絵文字、リンクや強調を跨ぐ選択を扱います。手入力引用の重複は従来どおり拒否し、曖昧な位置を推測しません。本文・版・資料が異なる引用は「対象変更・要確認」として表示し、移動や別文章への自動付替えは行いません。旧場面レビューは既存境界を維持します。旧固定版の表示本文が保存plainと異なる場合は全体コメントか既存返信を使い、古いデータを黙って書き換えません。

`post_study_review` はsecurity invokerで既存thread/comment RLSとアンカー検証triggerをそのまま使います。スレッドと初回コメントを一つのtransactionで保存し、失敗時の片方だけの保存を防止します。UUID request IDに同一内容を再送すると同一投稿になり、別内容への再利用は拒否します。参照共有先の練習回は明示選択し、別回・非会員・停止者・匿名へ閲覧や投稿権限を増やしません。既存返信・解決は維持します。schema追加は関数だけで既存資料を変換しません。

## 検証

- unit41件：Unicode、同文2箇所、複数block・改行・link/強調を跨ぐ正規化位置と逆変換、本文・版・資料変更の拒否。
- ブラウザ375/1440px：実pointerドラッグ選択、近傍操作、Alt+Shift+M、取消、focus後の引用保持、Enter/IME、投稿失敗時の入力保持、再試行の一意性、引用highlight/移動、本文編集後の不一致表示。
- DB：同文2箇所のUnicode引用、再送一意性、request付替え拒否、別座学アンカー偽装、位置偽装、別練習回への投稿と閲覧拒否、停止・匿名拒否、旧固定版の参加者権限、コメント衝突時にthreadもrollback。既存scene境界・返信/解決/RLSを含む全13 SQL260条件をtransaction内で再実行。削除後も他資料のmetadataを変更せず、参照先が復活しないことも確認。
- 追加の保存本文検証：HTML風文字列は文字列のまま表示され、javascriptリンクはactive hrefにならないことを隔離ブラウザfixtureで確認。

SPはChrome実ブラウザの375px viewportで選択・入力・スクリーンショットを確認したもので、物理スマホの長押しハンドル・OS IME・支援技術の実機読上げは未検証です。CSS Custom Highlight API未対応browserは通常のSelection表示へfallbackします。公開本番の本人資料を試験投稿で変更しません。

## 配信とrollback

削除機能PR #10上のstacked PRです。merge順は#10→本PRで、mergeは本人判断です。追加migration `202612240002` は既存pokecaとの一致とtransaction予行・rollback確認後に適用します。停止時は直前の削除版Pagesへ静的rollbackし、投稿済みthreads/commentsと既存保護表は保持します。関数を戻す場合も既存記録をdropせず、新UIからの投稿を停止する範囲に留めます。

公開済みsourceは `4ee51cc27ca88a267d7e19ab4a3743c97a9f4161`、固定deploymentは [6a36603d](https://6a36603d.pokeca-note.pages.dev)。本番buildのSP/PC操作2件とAuth回帰7件が成功しました。本人資料を使わず通信はfixtureで隔離しており、本番の実資料への投稿試験とは区別します。[配信・migration保持検証・rollback記録](production-deployment.md#文章選択レビュー2026-12-24)を参照してください。

2026-12-25に前提PR #10、PR #11、辞書PR #12を依存順にmainへマージし、最終mainからProduction配信しました。[現在のmerge・配信・検証記録](production-deployment.md#削除選択レビュー座学辞書のmain配信2026-12-25)を参照してください。上記の未merge記述は初回配信時点の履歴です。
