import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// GitHub Pages project site: https://syedr313.github.io/ai-daily-chronicle-live/
// Override with VITE_BASE=/ for a custom domain or user site.
export default defineConfig({
  plugins: [react()],
  base: process.env.VITE_BASE ?? "/ai-daily-chronicle-live/",
  build: {
    sourcemap: false,
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: "react", test: /node_modules\/react\// },
            { name: "react-dom", test: /node_modules\/(react-dom|scheduler)\// },
            { name: "router", test: /node_modules\/react-router/ },
          ],
        },
      },
    },
  },
});
