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

# Solana 上で同じ RWA に紐づくトークンのプールを比較
bun run api rwa-compare apple
bun run api rwa-compare gold
```

`list` のIDを `show` で確認し、`run` の最後にパラメータをJSONオブジェクトで渡します。必須のパスパラメータはIDと同じキー名でJSONに含めてください。その他の値はquery parameterとして送信されます。各API固有の必須・任意パラメータは `show` が表示する公式ドキュメントを参照してください。

成功したレスポンスは、取得時刻・リクエスト情報とともに `results/` に実行ごとのJSONファイルとして保存されます。`saveApiResult` は `src/utils/save-api-result.ts` に、APIリクエストとパスパラメータ処理は `src/utils/execute-api.ts` にあります。

## Solana の RWA プール比較

`rwa-compare` は [RWA の詳細](https://docs.coingecko.com/reference/rwas-id) から発行体と Solana ミントを取得し、最大6ミントについて [ミント別上位プール](https://docs.coingecko.com/reference/top-pools-contract-address) の1ページ目を照会します。1回の実行で最大7件の API リクエストを送ります。別の銘柄を探すには `bun run api run rwas-list` を使えます。

比較するのは、同じミントの各プールの USD 価格、準備金、24時間出来高です。価格差は正の価格と準備金が得られたプールを使い、`(最高値 / 最安値 - 1) × 100` で算出します。価格差は取得時点の観測値です。準備金はプール全体の評価額で、取引サイズごとの約定価格やスリッページはこの API 応答からはわかりません。

RWA の集計価格はトークン市場の集計値です。時間外の現物価格との乖離を検証するには、原資産の価格・観測時刻と、各発行体のトークン単位を別途そろえる必要があります。

一括実行は行いません。Pro APIでは成功したリクエストごとにクレジットを1消費するため、必要なエンドポイントを個別に実行してください。

## SOL ペーパートレード bot

`sample/` で実行します。初期残高は毎回 100 仮想 USD。デモはキー不要です。

```sh
bun run bot demo
bun run bot live 5
```

デモは架空の価格で待機 → 仮想購入 → 重複をスキップ → 仮想売却を再生します。
live は CoinGecko Pro の SOL/USD と更新時刻、Solana devnet の confirmed slot を取得します。
初回は即時、以降は30秒間隔で指定回数観測します。回数の既定は1、最大30。各観測につき CoinGecko と devnet に1回ずつ問い合わせます。

bot は手元の Bun プロセスで動きます。slot はチェーンが前進したことの確認に使います。価格の出所は CoinGecko です。価格更新または slot が進んでいない場合や、価格が120秒を超えて古い場合は見送ります。通信失敗時は停止します。

初回の有効価格を基準に、1%以上下がったら10仮想 USD で購入し、購入価格から1%以上上がったら保有分を売却します。売却価格を次の基準にします。手数料・スリッページは計算せず、注文と残高はメモリー内だけに保持します。ウォレット署名・オンチェーン送信はありません。
