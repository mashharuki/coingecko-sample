import { type ApiEndpoint, apiEndpoints } from "./utils/api-endpoints";
import { type ApiParams, executeApiEndpoint } from "./utils/execute-api";
import { compareSolanaRwa } from "./utils/solana-rwa";

function printUsage(): void {
  console.log(`CoinGecko Pro API tester

Commands:
  bun run api list [keyword]            List available Pro endpoints
  bun run api show <endpoint-id>        Show endpoint details and docs
  bun run api run <endpoint-id> [JSON]  Call one endpoint and save its response
  bun run api rwa-compare <rwa-id>      Compare Solana pools per RWA token

Examples:
  bun run api run ping
  bun run api run simple-price '{"vs_currencies":"usd","ids":"bitcoin"}'
  bun run api run coin-detail '{"id":"bitcoin","localization":false}'
  bun run api run onchain-top-pools '{"network":"eth"}'`);
}

function findEndpoint(id: string | undefined): ApiEndpoint {
  const endpoint = apiEndpoints.find((item) => item.id === id);
  if (!endpoint) {
    throw new Error(
      `Unknown endpoint "${id ?? ""}". Use "bun run api list" to see available IDs.`,
    );
  }
  return endpoint;
}

function printEndpoints(keyword?: string): void {
  const normalizedKeyword = keyword?.toLowerCase();
  const matches = apiEndpoints.filter((endpoint) => {
    if (!normalizedKeyword) {
      return true;
    }

    return [
      endpoint.id,
      endpoint.category,
      endpoint.path,
      endpoint.description,
    ].some((value) => value.toLowerCase().includes(normalizedKeyword));
  });

  console.log(`${matches.length} of ${apiEndpoints.length} Pro endpoints`);
  for (const endpoint of matches) {
    const tier = endpoint.availability === "Analyst+" ? " [Analyst+]" : "";
    console.log(
      `${endpoint.id.padEnd(38)} ${endpoint.path}${tier}\n  ${endpoint.description}`,
    );
  }

  if (matches.length === 0) {
    console.log("No endpoints matched that keyword.");
  }
}

function printEndpointDetails(endpoint: ApiEndpoint): void {
  console.log(`${endpoint.id} (${endpoint.category})`);
  console.log(`Method: GET`);
  console.log(`Path: ${endpoint.path}`);
  console.log(`Availability: ${endpoint.availability}`);
  console.log(`Description: ${endpoint.description}`);
  console.log(`Documentation: ${endpoint.docsUrl}`);

  const pathParams = [...endpoint.path.matchAll(/\{([^}]+)\}/g)].flatMap(
    (match) => (match[1] ? [match[1]] : []),
  );
  if (pathParams.length > 0) {
    const exampleParams = Object.fromEntries(
      pathParams.map((key) => [key, `<${key}>`]),
    );
    console.log(`Required path parameter keys: ${pathParams.join(", ")}`);
    console.log(`Example JSON: ${JSON.stringify(exampleParams)}`);
  } else {
    console.log(
      "This endpoint has no path parameters. Pass query parameters as a JSON object.",
    );
  }
  console.log("See the official docs for this endpoint's query parameters.");
}

function parseParams(json?: string): ApiParams {
  if (!json) {
    return {};
  }

  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch (error) {
    throw new Error(
      `Parameters must be valid JSON: ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  if (!isRecord(value)) {
    throw new Error("Parameters must be a JSON object.");
  }

  return value;
}

function isRecord(value: unknown): value is ApiParams {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function main(): Promise<void> {
  const [command, ...args] = process.argv.slice(2);

  if (command === "list") {
    printEndpoints(args.join(" "));
    return;
  }

  if (command === "show") {
    printEndpointDetails(findEndpoint(args[0]));
    return;
  }

  if (command === "run") {
    const endpoint = findEndpoint(args[0]);
    const params = parseParams(args[1]);
    const { response, resultPath } = await executeApiEndpoint(endpoint, params);
    console.log(JSON.stringify(response, null, 2));
    console.log(`結果を保存しました: ${resultPath}`);
    return;
  }

  if (command === "rwa-compare") {
    const comparison = await compareSolanaRwa(args[0] ?? "", (id, params) =>
      executeApiEndpoint(findEndpoint(id), params),
    );
    console.log(JSON.stringify(comparison, null, 2));
    if (comparison.tokens.some((token) => token.status === "error")) {
      process.exitCode = 1;
    }
    return;
  }

  printUsage();
}

main().catch((error: unknown) => {
  console.error("API tester error:", error);
  process.exitCode = 1;
});
