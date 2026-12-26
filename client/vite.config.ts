import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    strictPort: true,
    // The browser only talks to Vite, which forwards /api to Express. No CORS needed.
    proxy: { "/api": "http://localhost:3000" },
  },
});
