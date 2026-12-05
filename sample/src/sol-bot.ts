type Tick = { slot: number; usd: number; updatedAt: number };
type Book = {
  lastSlot: number;
  lastUpdate: number;
  anchor: number | null;
  entry: number | null;
  cash: number;
  sol: number;
};

const book: Book = {
  lastSlot: -1,
  lastUpdate: -1,
  anchor: null,
  entry: null,
  cash: 100,
  sol: 0,
};

function decide(tick: Tick, now: number): string {
  if (
    !Number.isSafeInteger(tick.slot) ||
    tick.slot <= book.lastSlot ||
    !Number.isFinite(tick.usd) ||
    tick.usd <= 0 ||
    !Number.isSafeInteger(tick.updatedAt) ||
    tick.updatedAt <= book.lastUpdate ||
    tick.updatedAt > now ||
    now - tick.updatedAt > 120
  ) {
    return "SKIP（古い・重複・不正な観測値）";
  }

  book.lastSlot = tick.slot;
  book.lastUpdate = tick.updatedAt;
  book.anchor ??= tick.usd;
  if (
    book.entry === null &&
    tick.usd <= book.anchor * 0.99 &&
    book.cash >= 10
  ) {
    book.sol = 10 / tick.usd;
    book.cash -= 10;
    book.entry = tick.usd;
    return "PAPER_BUY（基準から1%以上下落）";
  }
  if (book.entry !== null && tick.usd >= book.entry * 1.01) {
    book.cash += tick.usd * book.sol;
    book.sol = 0;
    book.entry = null;
    book.anchor = tick.usd;
    return "PAPER_SELL（購入時から1%以上上昇）";
  }
  return "HOLD（次の観測を待つ）";
}

function show(tick: Tick, now: number) {
  console.log(
    JSON.stringify({
      slot: tick.slot,
      priceUsd: tick.usd,
      priceTime: tick.updatedAt,
      decision: decide(tick, now),
      paperUsd: Number(book.cash.toFixed(4)),
      paperSol: Number(book.sol.toFixed(8)),
    }),
  );
}

async function liveTick(): Promise<Tick> {
  const { client } = await import("./lib/sdk");
  if (!client.proAPIKey)
    throw new Error("sample/.env に COINGECKO_PRO_API_KEY を設定してください");
  const [price, response] = await Promise.all([
    client.simple.price.get(
      { ids: "solana", vs_currencies: "usd", include_last_updated_at: true },
      { timeout: 10000, maxRetries: 0 },
    ),
    fetch("https://api.devnet.solana.com", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "getSlot",
        params: [{ commitment: "confirmed" }],
      }),
      signal: AbortSignal.timeout(10000),
    }),
  ]);
  if (!response.ok) throw new Error("Devnet RPC HTTP " + response.status);
  const rpc = await response.json();
  if (
    typeof rpc !== "object" ||
    rpc === null ||
    !("result" in rpc) ||
    typeof rpc.result !== "number" ||
    !Number.isSafeInteger(rpc.result)
  )
    throw new Error("Devnet slot を取得できませんでした");
  return {
    usd: price.solana?.usd ?? NaN,
    updatedAt: price.solana?.last_updated_at ?? NaN,
    slot: rpc.result,
  };
}

async function main() {
  const [mode = "demo", countArg, ...rest] = process.argv.slice(2);
  if (mode === "demo" && countArg === undefined) {
    console.log("教材用の架空価格・slot。仮想残高 100 USD。");
    const prices = [100, 98, 98, 100];
    prices.forEach((usd, index) => {
      const observation = index === 2 ? 1 : index;
      show(
        { slot: 10 + observation, updatedAt: 1000 + observation, usd },
        1000 + index,
      );
    });
    return;
  }
  const count = Number(countArg ?? 1);
  if (
    mode !== "live" ||
    rest.length ||
    !Number.isInteger(count) ||
    count < 1 ||
    count > 30
  ) {
    throw new Error("使い方: bun run bot demo | bun run bot live [1〜30]");
  }
  console.log(
    "CoinGecko SOL/USD × Solana devnet。仮想残高 100 USD。Ctrl+C で停止。",
  );
  for (let i = 0; i < count; i++) {
    if (i > 0) await Bun.sleep(30000);
    const tick = await liveTick();
    show(tick, Math.floor(Date.now() / 1000));
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "観測に失敗しました");
  process.exitCode = 1;
});
