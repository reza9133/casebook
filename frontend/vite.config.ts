import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  base: "./",
  build: { target: "es2022", chunkSizeWarningLimit: 1500, sourcemap: false },
  server: { host: true, port: 5173 },
  define: { "process.env": {} },
});
