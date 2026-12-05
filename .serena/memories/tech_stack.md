# 技術スタック

- ルートは Bun workspace ではない。各パッケージの `package.json` と `bun.lock` が依存関係の正本。インストールとスクリプト実行は対象ディレクトリで行う。
- `sample/` は Bun 上の TypeScript ESM。公式 `@coingecko/coingecko-typescript` SDK と Bun のファイル API を使う。
- `sample-app/` は Vite、React、TypeScript。Vite のサーバー側は Node 互換 API と `fetch` を使う。UI は Lism CSS と i18next。
- テストは両方 `bun:test`。整形は両方 Biome。Web の `lint` スクリプトは Oxlint。
