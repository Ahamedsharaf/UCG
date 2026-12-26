import { defineConfig } from "cf/config";
export default defineConfig({
  worker: {
    name: "ugc-factory",
    entrypoint: "./worker/index.ts",
    compatibilityDate: "2026-06-01",
    assets: {
      notFoundHandling: "single-page-application",
      runWorkerFirst: ["/api/*"],
    },
  },
});
