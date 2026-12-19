# 展開候補の選択UI

閉じたselectを大きくしても、ブラウザ/OSが描くnative popupの候補行サイズはCSSで保証できません。候補自体が小さいという実機指摘を受け、通常の単一選択はアプリ内の選択dialogへ変更しました。スマホは下部シート、PCは中央の最大640px幅です。形式・使用/相手デッキ・環境・役割・有効期限・共有先・レビュー条件など、アプリ内の`SelectControl`で共通利用します。

`shared/ui/SelectionSheet`は業務非依存の選択肢/value、検索、disabled、任意の候補描画だけを受け取ります。デッキの画像・系統・型・日本語名、ポケモンのメイン/サブや重複禁止、読み仮名の検索情報はfeature側が与えます。domainやapplicationへUI規則を移していません。

候補行は最低56px・文字17px、長い名前は行内で折り返し、現在値にチェックを表示します。候補が多ければ検索を出し、候補一覧だけを独立スクロールさせます。デッキは名称/画像付き、ポケモンは名前/画像付きで選びます。画像を提供できない環境では従来の文字fallbackと説明を維持し、新たな素材を配布しません。

native `dialog.showModal()`のtop layerで本文/下部navより前へ出し、背景を操作不可にします。閉じる・キャンセル・背景クリック・Escapeは値を変更せず、開いたボタンへfocusを戻します。初期focusは選択済み候補へ置き、検索欄へ自動focusしてスマホkeyboardを勝手に開きません。Tab/Shift+Tabはdialog内で循環し、矢印/Home/Endで有効な候補を移動、Enter/Spaceで選択します。検索中は文字編集とローカル絞り込みを保ち、Enterでは候補選択/親form送信をしません。IME確定も選択と扱わず、候補をタップ/クリックするか候補へfocusしてEnter/Spaceで確定します。モバイルの完了キーはdone表示のhintだけにし、検索ボタンは追加しません。

safe-areaとVisualViewportの高さ/下端に合わせてパネルを配置し、検索/閉じる/キャンセルを候補一覧と別に固定します。短いviewportも候補領域だけを縮めてスクロールさせます。実機のOS keyboard動作はviewport縮小試験と同一ではありません。

`SelectControl`内部のnative selectは、フォーム名/value/defaultValue、required、disabled、既存onChange、保存と再編集の契約を維持します。可視操作はラベル付きcombobox button、候補はlabel付きdialog/listbox/optionで表します。native bridgeはaccessibility tree/Tab順から除外し、必須未選択では最初の無効項目だけを案内します。複数必須項目でdialogを重ねません。フォームreset時はuncontrolled defaultValueを戻し、controlled valueは親の値を保持します。

候補を開く/検索する/取り消すだけでは未保存変更にしません。選択時は従来のchangeまたはfeatureの明示onDirtyを通し、未保存ガードを維持します。権限、会員、RLS、認証、実データは変更していません。

## 確認方法

保持中のLANデモを同じWi-Fiから `http://<PCのLAN IP>:5193/#/studies` で開き、「形式で絞り込み」を押すと候補パネルを確認できます。座学の新規入力では使用/相手デッキ、環境画面では形式や最新マーク、管理者デモのメンバー画面では役割/有効期限も同じパネルです。Google実認証用ではなく架空データのデモです。

`POKECA_UI_URL=http://127.0.0.1:5193 npx playwright test tests/selection-sheet.spec.ts` は320/375/393/430pxとPC1440pxで実際に候補を開き、検索・長名・選択済みチェック・独立スクロール・短viewport・キャンセル・Escape・背景・矢印/Enter・focus trap/復帰・必須/disabled/エラー・フォーム送信/reset・保存/再編集・未保存ガードを検証します。架空fixtureのスクリーンショットはignoredの`docs/selection-sheet-*.png`へ出力し、ソースや公開distへ同梱しません。既存の資料/種類/予定/認証/権限回帰も行います。実機本体とOS keyboardは本人確認が残ります。
