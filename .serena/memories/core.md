# coingecko-sample

- CoinGecko Pro / Onchain API の検証用リポジトリ。CLI の入口、SDK、結果ファイルの扱いは `mem:sample/core`。
- Web の UI、Vite API、Agent のストリーム、可視化は `mem:sample-app/core`。
- `sample/src/utils/api-endpoints.ts` が共有カタログの正本。CLI、Web の API Explorer、Web サーバーが直接参照する。カタログモジュールはブラウザーでも読み込まれるため、サーバー専用依存と認証情報は呼び出し側に置く。
- パッケージごとのツール構成は `mem:tech_stack`。起動、カタログ閲覧、実 API の呼び出しは `mem:suggested_commands`。リクエストと保存の実装規約は `mem:conventions`。変更後の確認は `mem:task_completion`。
- メモリーの追加・更新時は参照形式と記載基準を `mem:memory_maintenance` で確認する。
