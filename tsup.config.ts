import { copyFileSync } from "node:fs";
import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm"],
  dts: true,
  clean: true,
  banner: { js: '"use client";' },
  onSuccess: async () => copyFileSync("src/styles.css", "dist/styles.css"),
});
