import { defineConfig } from "vite";

// Bundles the scanner + CLI into a single dependency-free ESM file so the
// GitHub Action (and `npx` from a clone) can run it with plain `node`.
export default defineConfig({
  publicDir: false,
  build: {
    outDir: "dist-cli",
    emptyOutDir: true,
    target: "node18",
    minify: true,
    lib: {
      entry: "src/cli/index.ts",
      formats: ["es"],
      fileName: () => "leaklens.js",
    },
    rollupOptions: {
      external: [/^node:/],
      output: {
        banner: "#!/usr/bin/env node",
      },
    },
  },
});
