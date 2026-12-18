# ポケカ学習ノート

React / TypeScript / Supabaseで作る、日本語の座学・レビュー・練習会共有アプリです。ポートフォリオ向けのソースリポジトリで、実データや認証情報、第三者画像を含みません。アプリの公開デプロイはしていません。

## 実装を見る

このmainブランチはREADME・開発設定と最小の起動用土台です。**全実装は[feat/initial-app](https://github.com/yoshin04/pokeca-note/tree/feat/initial-app)と[初期実装Pull Request](https://github.com/yoshin04/pokeca-note/pull/1)をご覧ください。** PRはレビュー用で、まだマージしていません。

```sh
git switch feat/initial-app
npm ci
npm run dev
```

Googleログイン/招待/承認、非公開資料、スナップショット共有、文章レビュー、デッキ種類、練習会を実装しています。設定と検証の説明は実装ブランチのREADMEにあります。

## mainの土台を起動

Node.js 22.12以上（推奨24）で`npm ci`、`npm run dev`。`npm run typecheck` / `npm run lint` / `npm run build`で確認できます。既存設定を上書きせず、env値は端末で入力してください。

## ライセンスと素材

本人作成コードの再利用ライセンスは未設定です。公開閲覧と再利用許諾は別です。依存OSSのライセンスは各パッケージに従います。Pokémon等の名称・画像等に本リポジトリのライセンスを適用せず、画像・カードデータ・キャッシュ・スクリーンショットは同梱していません。権利確認済み・公式関連アプリとは主張しません。
