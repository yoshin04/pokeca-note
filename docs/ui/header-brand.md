# headerのブランド寸法（item149）

名前「ポケカノート」は変えず、文字と既存菱形の実描画高/縦中心を合わせる。Unicodeのfont依存を除くため同じ菱形をSVGで固定した。

UI担当の事前寸法に従いPC文字20px/line24・icon20×20、SP文字18px/line24・icon18×18、gap6px、inline-flex center。SPでもiconを表示する。文章の中央揃えやapp shell配置変更は行わない。

SP320/375/430、tablet768、PC1440で画像を実見し、ブランド140px以内（SP）、bell48px/account44pxと各4px以上の間隔、SP64px/PC68pxの既存一段header、横overflowなしを確認する局所回帰を追加。ベル/アカウント操作も確認する。before/after画像は実装者で比較し、独立UI受入はpreview完成後に依頼する。データ/API/Auth/schema無変更、本人承認済み・本番反映結果はPR35運用記録を参照。

独立UI確認で320/375pxだけ既存header狭幅指定のflex-startによりブランド全体が上寄りになる点を検出した。app-headerへalign-items:centerを明示し、左右のbrand/bell/account中心差1px未満を5幅で回帰する。
