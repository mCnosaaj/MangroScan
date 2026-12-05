import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "");
  return {
    build: {
      chunkSizeWarningLimit: 1000,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes("node_modules")) return undefined;
            if (id.includes("@tiptap") || id.includes("prosemirror-") || id.includes("orderedmap")) return "vendor-editor";
            if (id.includes("react-markdown") || id.includes("remark-") || id.includes("rehype-") || id.includes("micromark") || id.includes("mdast-") || id.includes("hast-") || id.includes("unified")) return "vendor-markdown";
            if (/node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/.test(id)) return "vendor-react";
            if (id.includes("leaflet") || id.includes("react-leaflet")) return "vendor-map";
            if (id.includes("exceljs")) return "vendor-excel";
            if (id.includes("jspdf") || id.includes("html2canvas") || id.includes("dompurify")) return "vendor-pdf";
            return "vendor";
          },
        },
      },
    },
    plugins: [
      {
        name: "mangroscan-dev-dependencies",
        config(config, { command, isPreview }) {
          if (command !== "serve" || isPreview) return;
          const host = String(config.server?.host ?? "127.0.0.1").replace(/[^a-zA-Z0-9.-]/g, "-");
          const port = config.server?.port ?? 5173;
          return {
            // Separate the LAN app's optimized modules from browser-test dev servers.
            cacheDir: config.cacheDir ?? `node_modules/.vite/dev-${host}-${port}`,
            optimizeDeps: { include: ["recharts"] },
          };
        },
      },
      react(),
      tailwindcss(),
    ],
    server: {
      host: "127.0.0.1",
      port: 5173,
      proxy: {
        "/ai-api": {
          target: env.VITE_AI_API_PROXY_TARGET || "http://127.0.0.1:8001",
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/ai-api/, ""),
        },
      },
    },
  };
});
