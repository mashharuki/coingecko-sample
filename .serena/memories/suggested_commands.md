# 開発コマンド

- 各パッケージで `bun install`。実 API を使うときは対象パッケージで `cp .env.example .env` を実行し、`COINGECKO_PRO_API_KEY` を設定する。
- CLI は `cd sample`。ローカルのカタログ閲覧は `bun run api list [keyword]`、`bun run api show <id>`。実 API 呼び出しは `bun run api run <id> '<JSON object>'`。 `bun run dev` は BTC 価格を取得する SDK サンプルを即時実行する。
- Web は `cd sample-app` の後に `bun run dev`。API と画面を通しで確認できる。
- 整形が必要なら対象パッケージで `bun run format`。検証コマンドは `mem:task_completion`。
