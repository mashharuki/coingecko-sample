import Coingecko from "@coingecko/coingecko-typescript";

// API クライアント作成
export const client = new Coingecko({
  proAPIKey: process.env["COINGECKO_PRO_API_KEY"],
  environment: "pro", 
});
