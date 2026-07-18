import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

const rootDirectory = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig(({ mode }) => {
  const contentBuild = mode === "content";

  return {
    plugins: contentBuild ? [] : [vue()],
    publicDir: contentBuild ? false : "public",
    build: contentBuild
      ? {
          outDir: "dist",
          emptyOutDir: false,
          copyPublicDir: false,
          rollupOptions: {
            input: resolve(rootDirectory, "src/content/index.ts"),
            output: {
              format: "iife",
              inlineDynamicImports: true,
              entryFileNames: "content.js"
            }
          }
        }
      : {
          outDir: "dist",
          emptyOutDir: true,
          rollupOptions: {
            input: {
              popup: resolve(rootDirectory, "popup.html"),
              background: resolve(rootDirectory, "src/background/service.ts")
            },
            output: {
              entryFileNames: (chunk) =>
                chunk.name === "background" ? "background.js" : "assets/[name]-[hash].js",
              chunkFileNames: "assets/[name]-[hash].js",
              assetFileNames: "assets/[name]-[hash][extname]"
            }
          }
        }
  };
});
