# 練習日程と外部カレンダー（item167）

## 現行仕様と調査の区別

Google Calendar API/OAuth scopeによる同期は実装していない。既存Google TEMPLATE URLは予定作成画面を開くもので、Google側で保存する必要がある。
参加/本人予定提出/座学共有は外部カレンダー保存とは別状態。外部保存済みをこのアプリから確認できないため登録完了/同期済みを表示しない。
指定された2会の保存日時/生成結果は権限のある対象projectへread-only監査し、既存UTC/JST変換と別UIDを独立parserで確認した。
予定データや外部カレンダーは変更していない。利用者がGoogle側でどの操作をしたかは未検証で、生成不良と断定しない。

## UI

一覧は日程（曜日/時刻）から読み、場所/実際の参加・予定状態を表示。表示は日本時間（Asia/Tokyo）と明記し、編集入力は従来どおり端末の時間帯。
詳細の日程付近に「カレンダーに追加」。必要時にGoogle/ICSの2選択を表示、公開する固定名/日時/場所を直前に説明する。
Googleは別タブで開き、Google側保存が必要と表示する。ICSはファイル保存開始までのfeedbackに留め、対応アプリでの取り込みと重複の注意を必要時に示す。
同一操作の1秒内再送を抑止し、Esc/閉じるで呼出元へfocus復帰。calendar操作で参加/提出/共有を変えない。
本人の予定→共有座学→参加者→管理のDOM順。PCは準備/共有を主領域、参加者を副領域へ。参加リンク発行/他人追加の権限は維持し、calendarと分離する。

## ICSと互換性

既存のUTC Z DTSTART/DTEND/DTSTAMP、安定UID、UTF-8 octet folding、CRLFと固定名/テーマ非出力を維持。
CR単独もTEXT改行escapeへ正規化、UIDへ改行を持ち込んでも新content lineを注入できないようescape。
終日フィールドは既存モデルにないため常に日時付きイベント。00:00始まりも勝手に終日化しない。終了は開始より後。
ファイル名は日付+短いIDのASCII .ics（テーマ/場所は含めない）。UID自体は従来のままで、日時編集だけで別UIDにしない。
旧downloadはDOM未接続anchorのclick直後にblob URLを解放していた。汎用downloadTextはDOMへ接続し、click後にanchorを除去、60秒後にURLを解放する。
これらは互換性上の改善であり、特定の物理端末の失敗原因を実証したという意味ではない。

一次資料：[RFC5545](https://www.rfc-editor.org/rfc/rfc5545) / [anchor download](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/a#download) / [revokeObjectURL](https://developer.mozilla.org/en-US/docs/Web/API/URL/revokeObjectURL_static)。2027-01-02確認。

## 検証・制限

unitはJST/UTC、日跨ぎ、escape/CR単独、UTF-8行長、同一UID、timed/非公開情報除外、Google URLの項目限定を確認。
一時的な隔離環境のical.js2.2.1で生成結果を独立parse（本番依存を追加しない）。
browserは5幅、異なる端末timezoneでも日本時間表示、ICS download実ファイル/filename/遅延URL解放、連打抑止、Google遷移fixtureと保存案内、focus、参加/共有不変を確認。
実Googleアカウントへのログイン/登録、物理OSの取り込み挙動は検証していない。本PRはpreviewまで、本番反映は具体修正提示後に別判断。
