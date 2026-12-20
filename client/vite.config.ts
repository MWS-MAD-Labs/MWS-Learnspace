import adapter from "@sveltejs/adapter-static";
import { sveltekit } from "@sveltejs/kit/vite";
import { vitePreprocess } from "@sveltejs/vite-plugin-svelte";
import { svelteTesting } from "@testing-library/svelte/vite";
import path from "node:path";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const appBasePath = (env.PUBLIC_APP_BASE_PATH ?? (mode === "production" ? "/learnspace" : "")) as "" | `/${string}`;

  return {
    plugins: [
      sveltekit({
        // SPA: every route falls back to index.html, the API lives on the Hono server.
        adapter: adapter({ fallback: "index.html" }),
        paths: { base: appBasePath },
        preprocess: vitePreprocess(),
      }),
      svelteTesting(),
    ],
    css: {
      preprocessorOptions: {
        scss: {
          // Breakpoint and mixin helpers are available in every component style.
          loadPaths: [path.resolve("src/styles")],
          additionalData: `@use "breakpoints" as *; @use "mixins" as *;\n`,
        },
      },
    },
    server: {
      port: 5181,
      strictPort: true,
      // One origin for the app: the Hub cookie and SSO redirects stay on APP_BASE_URL.
      proxy: { "/api": "http://localhost:3020" },
    },
    test: {
      environment: "jsdom",
      include: ["src/**/*.test.ts"],
      setupFiles: ["src/test/setup.ts"],
    },
  };
});
