import { handOffline } from "./hand/offline.js";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";
import { coingeckoServerPlugin } from "./src/server/vite-plugin.js";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  return {
    server: { fs: { allow: [".."] } },
    build: {
      rolldownOptions: {
        input: { lab: "index.html", hand: "hand/index.html" },
      },
    },
    plugins: [
      handOffline(),
      react(),
      coingeckoServerPlugin(env.COINGECKO_PRO_API_KEY),
    ],
  };
});
