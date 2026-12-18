import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";

/** Groups third-party code into a few long-cached chunks so the app chunk stays small. */
function vendorChunk(id: string): string | undefined {
  if (!id.includes("node_modules")) return undefined;
  const parts = id.split("node_modules/").pop()!.split("/");
  const name = parts[0].startsWith("@") ? `${parts[0]}/${parts[1]}` : parts[0];
  if (["react", "react-dom", "react-router", "react-router-dom", "scheduler", "@remix-run/router"].includes(name)) return "react";
  if (name.startsWith("@radix-ui/") || name.startsWith("@floating-ui/")) return "radix";
  if (name === "recharts" || name.startsWith("d3-") || name === "victory-vendor") return "charts";
  if (name === "lucide-react") return "icons";
  return "vendor";
}

// https://vitejs.dev/config/
export default defineConfig({
  server: {
    host: "::",
    port: 8080,
  },
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    chunkSizeWarningLimit: 700,
    rollupOptions: {
      output: {
        manualChunks: vendorChunk,
      },
    },
  },
});
