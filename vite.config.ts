import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// Relative base so the built site works at https://<user>.github.io/<repo>/
// (and from any sub-path). Built files go to docs/ for GitHub Pages.
export default defineConfig({
  root: "src",
  base: "./",
  publicDir: "public",
  plugins: [react(), tailwindcss()],
  build: {
    outDir: "../docs",
    emptyOutDir: true,
    assetsInlineLimit: 0,
    sourcemap: false,
  },
});
