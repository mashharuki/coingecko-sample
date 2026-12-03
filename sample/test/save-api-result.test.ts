import { expect, test } from "bun:test";
import { unlink } from "node:fs/promises";
import { saveApiResult } from "../src/utils/save-api-result";

test("saves each API result to a separate JSON file", async () => {
  const savedPaths: string[] = [];

  try {
    savedPaths.push(
      await saveApiResult({
        name: "test/result",
        request: { endpoint: "/test", params: { id: 1 } },
        response: { value: "first" },
      }),
    );
    savedPaths.push(
      await saveApiResult({
        name: "test/result",
        request: { endpoint: "/test", params: { id: 2 } },
        response: { value: "second" },
      }),
    );

    expect(savedPaths[0]).not.toBe(savedPaths[1]);
    expect(savedPaths[0]).toMatch(/^results\/test-result-/);

    const savedFiles = await Promise.all(
      savedPaths.map((path) =>
        Bun.file(new URL(`../${path}`, import.meta.url)).json(),
      ),
    );

    expect(savedFiles[0]).toMatchObject({
      request: { endpoint: "/test", params: { id: 1 } },
      response: { value: "first" },
    });
    expect(savedFiles[1]).toMatchObject({
      request: { endpoint: "/test", params: { id: 2 } },
      response: { value: "second" },
    });
  } finally {
    await Promise.all(
      savedPaths.map((path) => unlink(new URL(`../${path}`, import.meta.url))),
    );
  }
});
