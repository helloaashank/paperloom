import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [
    react(),
    {
      name: "paperloom-document-api",
      async configureServer(server) {
        const { createApiApp } = await import("./server/api.mjs");
        server.middlewares.use("/api", createApiApp());
      },
    },
  ],
  server: {
    host: "0.0.0.0",
    port: 3000,
    strictPort: true,
  },
});
