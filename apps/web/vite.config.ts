import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig(({ mode }) => {
  // Optional: set VITE_DEV_API_TARGET in apps/web/.env.local to run the web app against another
  // API (for example the deployed one) instead of localhost:3000. See apps/web/.env.example.
  const env = loadEnv(mode, ".");

  return {
    plugins: [react(), tailwindcss()],
    server: {
      port: 5173,
      // Calls to /api go to the NestJS API during development (no CORS issues).
      proxy: {
        "/api": {
          target: env.VITE_DEV_API_TARGET || "http://localhost:3000",
          changeOrigin: true,
        },
      },
    },
    test: {
      environment: "jsdom",
      setupFiles: ["./src/test/setup.ts"],
    },
  };
});
