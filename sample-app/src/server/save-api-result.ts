import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join, relative, resolve } from "node:path";

type SaveApiResultOptions<Request, Response> = {
  name: string;
  request: Request;
  response: Response;
};

const resultsDirectory = resolve(process.cwd(), "results");

export async function saveApiResult<Request, Response>({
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

  const fetchedAt = new Date();
  const fileName = `${safeName}-${fetchedAt
    .toISOString()
    .replaceAll(":", "-")}-${randomUUID()}.json`;
  const filePath = join(resultsDirectory, fileName);
  await mkdir(resultsDirectory, { recursive: true });
  await writeFile(
    filePath,
    JSON.stringify(
      { fetchedAt: fetchedAt.toISOString(), request, response },
      null,
      2,
    ),
    { flag: "wx" },
  );
  return relative(process.cwd(), filePath);
}
