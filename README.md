# My Web Games Site

Cloudflare Workers (Static Assets) 向けの Web ゲームポータル構成です。

## ディレクトリ構成

- `wrangler.jsonc` : Cloudflare Workers の設定ファイル
- `public/` : 公開される静的ファイル一式
  - `index.html` / `portal.css` / `portal.js` : ゲーム一覧ポータル
  - `data/games.json` : ゲーム一覧データ（ここに追記するとトップにカードが増えます）
  - `games/trump-tower/` : 3D トランプタワーゲーム
  - `_headers` : ゲームごとのレスポンスヘッダー設定
  - `404.html` : 404 ページ
- `src/` : 将来ランキング API などを追加したくなった場合の Worker 用フォルダ

## ローカルで動作確認

```bash
npx wrangler dev
```

## Cloudflare Workers へデプロイ

```bash
npx wrangler deploy
```
