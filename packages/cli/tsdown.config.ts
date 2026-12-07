import { defineConfig } from "tsdown";

export default defineConfig({
  entry: ["src/index.ts"],
  format: "esm",
  platform: "node",
  target: "node22.12",
  dts: false,
  clean: true,
  // Workspace packages are private: inline them. Real dependencies stay external.
  deps: { alwaysBundle: [/^@stackseal\//] },
});
