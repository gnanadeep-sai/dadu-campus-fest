import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Read the .env in the main folder. Only variables starting with these names
  // reach the browser, so secrets such as DATABASE_URL stay on the server.
  envDir: "..",
  envPrefix: ["VITE_", "GOOGLE_CLIENT_ID"],
  server: {
    port: 5173,
    strictPort: true,
    // The browser only talks to Vite, which forwards /api to Express. No CORS needed.
    proxy: { "/api": "http://localhost:3000" },
  },
});
