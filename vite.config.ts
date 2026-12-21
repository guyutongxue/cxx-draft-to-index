import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";
import path from "node:path";

export default defineConfig({
  root: "src/web",
  plugins: [
    react(),
    {
      name: "serve-std-index",
      configureServer(server) {
        for (const file of ["std-index.json", "link-map.json"]) {
          server.middlewares.use("/" + file, (_req, res) => {
            res.setHeader("Content-Type", "application/json");
            try {
              res.end(
                readFileSync(path.resolve(import.meta.dirname, "dist", file)),
              );
            } catch {
              if (file === "std-index.json") res.statusCode = 404;
              res.end("{}");
            }
          });
        }
      },
    },
  ],
  build: {
    outDir: "../../dist",
    emptyOutDir: false,
  },
});
