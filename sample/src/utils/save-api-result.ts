import { mkdir } from "node:fs/promises";

type SaveApiResultOptions<Request, Response> = {
  name: string;
  request?: Request;
  response: Response;
};

const resultsDirectory = new URL("../../results/", import.meta.url);

export async function saveApiResult<Request = unknown, Response = unknown>({
  name,
  request,
  response,
}: SaveApiResultOptions<Request, Response>): Promise<string> {
  const safeName = name
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/^[-_]+|[-_]+$/g, "");

  if (!safeName) {
    throw new Error("Result name must contain at least one letter or number.");
  }

  const timestamp = new Date();
  const fileName = `${safeName}-${timestamp
    .toISOString()
    .replaceAll(":", "-")}-${crypto.randomUUID()}.json`;

  await mkdir(resultsDirectory, { recursive: true });

  const resultFile = Bun.file(new URL(fileName, resultsDirectory));
  await resultFile.write(
    JSON.stringify(
      {
        fetchedAt: timestamp.toISOString(),
        request,
        response,
      },
      null,
      2,
    ),
  );

  return `results/${fileName}`;
}
