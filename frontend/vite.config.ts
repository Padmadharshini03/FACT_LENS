import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Frontend-only build: no API proxy is needed. Output goes to dist/ (Vercel's Vite preset default).
export default defineConfig({
  plugins: [react()],
  server: { port: 5173 },
  build: {
    chunkSizeWarningLimit: 1200,
    rollupOptions: { output: { manualChunks: { react: ["react", "react-dom", "react-router-dom"], charts: ["recharts"] } } },
  },
});
