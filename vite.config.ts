import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    host: "0.0.0.0",
    port: 3000,
    strictPort: true,
    // Set PREVIEW_ALLOWED_HOST to the preview hostname instead of hardcoding one,
    // so the host does not have to be committed to this file.
    allowedHosts: process.env.PREVIEW_ALLOWED_HOST ? [process.env.PREVIEW_ALLOWED_HOST] : undefined,
  },
  build: {
    outDir: "dist",
    sourcemap: false,
  },
});
