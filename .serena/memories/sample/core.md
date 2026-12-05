# CLI（sample/）

- `src/cli.ts` が `list`、`show`、`run` の入口。 `src/index.ts` は SDK の BTC 価格取得デモで別の入口。
- `src/utils/execute-api.ts` の `prepareApiRequest` がパスとクエリを組み立て、`executeApiEndpoint` が `src/lib/sdk.ts` の Pro クライアントを使って GET を実行する。
- `src/utils/save-api-result.ts` はモジュールからの相対位置で `sample/results/` に保存する。このディレクトリには Git 管理済みのサンプルがある。実 API の検証で生成した結果を追加する際は内容を確認する。
- CLI の引数と実行例は `sample/README.md`。
