# Web（sample-app/）

- `src/App.tsx` が画面を選択し、`src/components/` が Explorer、ワークフロー、Market Agent、結果表示を担当する。文言は `src/i18n.ts`。テーマ変数と共通スタイルは `src/index.css`、画面スタイルは `src/App.css`。
- `src/api.ts` がブラウザー側の POST クライアント。 `src/server/vite-plugin.ts` が開発時の `/api/coingecko` と `/api/agent` を提供する。Vite の静的ビルドで API を使うには別途サーバー実装が必要。
- `src/server/coingecko.ts` はカタログ ID から固定の CoinGecko Pro API 宛てに GET し、成功結果を起動ディレクトリ基準の `results/` に保存する。通常の起動場所は `sample-app/` で、その結果ディレクトリは Git の対象外。
- Agent のストリーム契約を変えるときは `src/server/market-agent.ts` のイベント型、Vite の SSE 配信、`src/api.ts` の受信処理、`MarketAgent.tsx` の表示を確認する。モデル提供元のキーは画面のメモリーに保持し、リクエストごとにローカル API に渡す。
- 汎用の応答整形は `src/data/response-view.ts` と `JsonResult.tsx`。チャートや市場データ向けの変換は `src/data/visualization-data.ts` と `DataVisualizations.tsx`。
