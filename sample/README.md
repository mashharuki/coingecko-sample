# CoinGecko Pro API tester

Pro APIのエンドポイント101件を一覧から選び、1件ずつ実行するBun CLIです。通常のPro APIとOnchain APIを収録しています。Proプラン対象外のEnterprise専用エンドポイントは含めていません。

## Setup

`sample/.env` にPro APIキーを設定します。キーはソースコードやコマンド引数に書かないでください。

```env
COINGECKO_PRO_API_KEY=your-pro-api-key
```

## Commands

以下のコマンドは `sample/` ディレクトリで実行してください。

```sh
# 全エンドポイントを表示（キーワードで絞り込み可能）
bun run api list
bun run api list onchain

# 1つのエンドポイントの利用プランと公式パラメータドキュメントを表示
bun run api show simple-price

# 例: BTCのUSD価格を取得
bun run api run simple-price '{"vs_currencies":"usd","ids":"bitcoin"}'

# 例: コインの詳細（パスパラメータもJSONに含める）
bun run api run coin-detail '{"id":"bitcoin","localization":false}'

# 例: Onchainのネットワーク別上位プール
bun run api run onchain-top-pools '{"network":"eth"}'
```

`list` のIDを `show` で確認し、`run` の最後にパラメータをJSONオブジェクトで渡します。必須のパスパラメータはIDと同じキー名でJSONに含めてください。その他の値はquery parameterとして送信されます。各API固有の必須・任意パラメータは `show` が表示する公式ドキュメントを参照してください。

成功したレスポンスは、取得時刻・リクエスト情報とともに `results/` に実行ごとのJSONファイルとして保存されます。`saveApiResult` は `src/utils/save-api-result.ts` に、APIリクエストとパスパラメータ処理は `src/utils/execute-api.ts` にあります。

一括実行は行いません。Pro APIでは成功したリクエストごとにクレジットを1消費するため、必要なエンドポイントを個別に実行してください。