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
