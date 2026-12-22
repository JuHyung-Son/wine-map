import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { seoPages } from "./seo";

const api = "http://127.0.0.1:8090";

export default defineConfig({
  test: { setupFiles: ["./testSetup.ts"] },
  plugins: [react(), seoPages(), {
    name: "business-previews",
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        const request = req as { url?: string };
        request.url = request.url?.replace(/^(\/demo\/singlefile|\/[pw]\/demo|\/business\/onboarding)\/?(?=\?|$)/, "$1.html")
          .replace(/^\/w\/[a-z0-9-]+\/?(?=\?|$)/, "/w/template.html");
        next();
      });
    },
  }],
  server: {
    host: "127.0.0.1",
    port: 5173,
    proxy: { "/api": api, "/tiles": api, "/ign": api },
  },
  build: {
    chunkSizeWarningLimit: 1500,
    rolldownOptions: { input: ["index.html", "demo/singlefile.html", "p/demo.html", "w/demo.html", "w/template.html", "business/onboarding.html"] },
  },
});
