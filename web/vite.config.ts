import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { seoPages } from "./seo";

const api = "http://127.0.0.1:8090";

export default defineConfig({
  plugins: [react(), seoPages()],
  server: {
    host: "127.0.0.1",
    port: 5173,
    proxy: { "/api": api, "/tiles": api, "/ign": api },
  },
  build: { chunkSizeWarningLimit: 1500 },
});
