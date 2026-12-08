import { defineConfig } from "tsdown";

export default defineConfig({
  entry: ["src/index.ts", "src/worker.ts"],
  platform: "node",
  format: "esm",
  dts: false,
  deps: {
    alwaysBundle: [/^@cashflow\//],
  },
});
