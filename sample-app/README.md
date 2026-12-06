# CoinGecko Lab

React, Vite, TypeScript, and Lism CSS workbench for the CoinGecko Pro API catalog and selected hackathon-kit workflows.
The interface is localized in Japanese with i18next.

## Run locally

Requirements: Bun and a CoinGecko API key with access to the endpoints you want to call.

```sh
bun install
cp .env.example .env
```

Set `COINGECKO_PRO_API_KEY` in `.env`, then start the app:

```sh
bun run dev
```

The Vite development server hosts both the UI and the local API routes. The CoinGecko key is read by the server and is not included in browser bundles. Successful API responses, including wallet data, are written to `results/`; that directory is git-ignored.
API responses are shown as readable, paginated tables where possible, with the original JSON available in a collapsed section.

## Workflows

- **API Explorer** — search and manually run the 101 catalogued Pro and Onchain GET endpoints. Some endpoints are restricted to Analyst+ plans; each endpoint shows its access level.
- **Wallet** — retrieve balances and PnL for a public wallet. Networks in one request must belong to the same VM family.
- **RWA Analytics** — load tokenized RWA markets and a selected asset's 30-day chart. Under **Solana の RWA プール比較**, try `apple`, `nvidia`, `tesla`, or `gold` to discover CoinGecko-listed Solana mints and compare prices, reserves, and 24-hour volume across pools for each mint. See the [comparison method](../sample/README.md#solana-の-rwa-プール比較).
- **Trading Screener** — rank pools by 24-hour volume or query pools using the `rwa_stock` quote-token preset.
- **Market Agent** — use a supported OpenAI, OpenRouter, Anthropic, or Gemini model with market, news, wallet, RWA, pool, and price tools. Each turn is limited to four tools and eight CoinGecko requests per question. Enter the model-provider key in the page; it is held in page memory and sent to the local server for that request, not stored in local storage. Tool calls and their result-file paths are shown in the conversation.

API calls are user-triggered; opening a page does not consume API credits. Each successful CoinGecko request may consume credits according to the user's plan. Wallet results contain public onchain data, so use only addresses you are comfortable storing locally.

## Checks

```sh
bun run test
bun run lint
bun run build
```

## Deployment note

The CoinGecko proxy and Market Agent are implemented as Vite development-server middleware. They are not included in the static production build. Production hosting requires an equivalent server-side API proxy and agent endpoint; do not expose the CoinGecko key in client-side environment variables.

## Market Hand

`bun run dev` で表示される URL の `/hand/` から遊べます。共有用の固定リンクは `/hand/?case=aaplx-20261205-v1`。端末ごとに判断を保存し、結果の URL に勝敗を含めません。CLI 版は `bun hand/play.ts`。PWA は `bun run build` → `bun run preview` の本番ビルドで確認できます。公開時は dist を HTTPS のサイトルートに配置してください。ゲームに API キーは不要です。

局面は 2026-12-05（土）10:00–12:00 UTC の Solana AAPLx/USDC。CoinGecko のプール別 trades/range を2プールについてカーソル末尾まで取得し、有効な AAPLx 側の USD 価格と取引署名を hand.json に固定しています。対象ミントと両プールのアドレス、取得時刻、観測範囲を同ファイルに収録。各区間の件数は固有署名、売買額は各プールのスワップ金額の合計です。2プールの収録範囲内での観測で、全市場の取引量を示すものではありません。

10:40 UTC の価格を最初の比較基準とし、10:50、11:10 に判断、11:50 に終了評価します。各時刻より後の基準プール先頭約定を採点に使います。同じ秒の約定は収録 ID 順。未丸めの数量で計算し、0.001 チップ単位の最終スコアで勝敗を決めます。開始時は100チップ。フロップで「取引の偏り」「価格の鮮度」「取引の大きさ」から1枚を選び、情報はその時刻で固定します。botも鮮度の1枚だけを選び、両プールとも120秒以内の約定がある場合に参加します。参加したbotは前区間より高ければ未保有時に10チップ購入、低ければ保有分を全売却、それ以外は待機します。換金・署名・実注文はありません。

初見試遊では5人に共有リンクだけを渡し、操作の説明をせず、完走人数と初戦の結果画面で「別の日も遊びたい」を押した人数を観察します。目安は4人完走、3人が希望。希望は端末内にだけ保存します。
