import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  build: {
    chunkSizeWarningLimit: 1000,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes("node_modules")) return undefined;
          if (id.includes("react") || id.includes("react-dom") || id.includes("react-router-dom")) return "vendor-react";
          if (id.includes("@supabase")) return "vendor-supabase";
          if (id.includes("leaflet") || id.includes("react-leaflet")) return "vendor-map";
          if (id.includes("exceljs")) return "vendor-excel";
          if (id.includes("jspdf") || id.includes("html2canvas") || id.includes("dompurify")) return "vendor-pdf";
          return "vendor";
        },
      },
    },
  },
  plugins: [react(), tailwindcss()],
  server: {
    host: "127.0.0.1",
    port: 5173,
  },
});
