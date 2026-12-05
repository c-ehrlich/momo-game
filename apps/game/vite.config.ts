import { defineConfig } from "vite";
import { resolve } from "node:path";

export default defineConfig({
  server: { host: true },
  build: {
    target: "es2022",
    chunkSizeWarningLimit: 6000,
    rollupOptions: {
      input: { main: resolve(import.meta.dirname, "index.html"), lab: resolve(import.meta.dirname, "lab.html"), family: resolve(import.meta.dirname, "family.html") },
    },
  },
});
