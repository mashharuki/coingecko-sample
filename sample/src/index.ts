import { client } from "./lib/sdk";
import { saveApiResult } from "./utils/save-api-result";

/**
 * メイン関数
 * BTCの価格情報を取得し、結果を保存するサンプルコード
 */
async function main() {
  const params = {
    vs_currencies: "usd",
    ids: "bitcoin",
  };

  // 価格情報を取得(USD建てのビットコイン価格を取得する)
  const price = await client.simple.price.get(params);

  console.log(price);

  const resultPath = await saveApiResult({
    name: "simple-price",
    request: {
      endpoint: "/simple/price",
      params,
    },
    response: price,
  });
  console.log(`結果を保存しました: ${resultPath}`);
}

main();
