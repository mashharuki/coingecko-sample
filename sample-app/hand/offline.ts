import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Plugin } from "vite";

// Generate the cache from the built game entry, including its shared React chunks.
export function handOffline(): Plugin {
  return {
    name: "hand-offline",
    apply: "build",
    async writeBundle(options, bundle) {
      const dir = options.dir!;
      const html = await readFile(join(dir, "hand/index.html"), "utf8");
      const files = new Set([
        "/hand/",
        "/hand/manifest.webmanifest",
        "/hand/icon-192.png",
        "/hand/icon-512.png",
      ]);
      function collect(path: string) {
        if (files.has(path)) return;
        files.add(path);
        const chunk = bundle[path.slice(1)];
        if (chunk?.type === "chunk")
          for (const dep of chunk.imports) collect("/" + dep);
      }
      for (const match of html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g))
        collect(match[1]);
      const hash = createHash("sha256").update(html);
      for (const path of [...files].filter((path) => path !== "/hand/"))
        hash.update(await readFile(join(dir, path.slice(1))));
      const cache = "market-hand-" + hash.digest("hex").slice(0, 16);
      await writeFile(
        join(dir, "hand/sw.js"),
        `
const CACHE = ${JSON.stringify(cache)};
const FILES = ${JSON.stringify([...files])};
self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)));
});
self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith("market-hand-") && key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});
self.addEventListener("fetch", event => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin) return;
  const path = event.request.mode === "navigate" && url.pathname === "/hand/" ? "/hand/" : url.pathname;
  if (FILES.includes(path)) event.respondWith(caches.open(CACHE).then(async cache => await cache.match(path) || fetch(event.request)));
});
`,
      );
    },
  };
}
