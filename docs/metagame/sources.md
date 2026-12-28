> item155の再調査では公開feed/対象記事に具体的な禁止を発見していないことと、明示許諾文が見当たらないことを区別した。低頻度取得・公式カードの具体条項・source別停止は [collection.md](collection.md#取得条件の証拠と判断境界) に記録。以下は初版の検査履歴。

# 取得元の条件と検証（2026-12-28）

初版の自動収集は無効。個人利用・公開HTML・robotsの許可を、定期大量取得/転載/再利用の許諾根拠にしない。明示的な許可範囲を確認できるまでは、少数の公開HTML検証と手動/CSV取込に限定する。記事HTML・画像・個人投稿全文や選手名をappへ保存せず、公式ID・結果に必要な事実と出典・分類rawだけを扱う。

確認したprimary sources:

- [ポケカブックのポリシー](https://pokecabook.com/privacy-policy) と [robots.txt](https://pokecabook.com/robots.txt)。検索URLに対するdisallowを確認したが、分析用の継続取得/データ再利用を明示許可する条件は今回確認できていない。
- [ポケカ飯のポリシー](https://pokekameshi.com/privacy-policy/) と [robots.txt](https://pokekameshi.com/robots.txt)。wp-adminに対する制限等を確認したが、同様に継続取得/再利用の明示許可は未確認。

これは許諾済みという判断でも、法的結論でもない。取得先の条件変更や公式側の利用条件も別途確認が必要。現時点ではブラウザから対象サイトへfetchしない・cronを作らない。出典リンクを開く場合はnoopener/noreferrerとno-referrerを用いる。

少数検証は既に取得されていた [ポケカブック12/27結果](https://pokecabook.com/archives/363653) と [ポケカ飯12/27結果](https://pokekameshi.com/cityleague20261227/) の公式結果リンク境界で行った。公式eventID [札幌1170207](https://players.pokemon-card.com/event/detail/1170207/result) と [郡山1170203](https://players.pokemon-card.com/event/detail/1170203/result) は各source16件ずつの公式deckIDと順が一致。2source×2eventの64観測を64入賞とせず、32結果として来歴を統合する。記事前部の紹介deckリンクは結果境界より前なので対象外。段組/記事構造変更で16件・一意性・境界が崩れればparserは停止する。

`publicResultAdapters.ts` はネットを持たないoffline検査器で、結果slotとdeckIDだけを返す。positionを同率順位のrankと誤認せず、日付/分類/順位/公式結果との対応は別の正規化・確認を必要とする。HTML全体や個人投稿を成果物へ再配布しない。カード別採用率には公式deckIDだけでは足りず、cardID・名前・枚数の60枚が入賞結果に対応付いたリストが必要。未取得を0採用で埋めない。
