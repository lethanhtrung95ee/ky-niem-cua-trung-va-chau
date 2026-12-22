import react from "@vitejs/plugin-react";
import { loadEnv, type Plugin } from "vite";
import { defineConfig } from "vitest/config";
import { base } from "./site.config.ts";

// GitHub Pages cannot send headers, so the policy is a <meta> tag. It is added to
// builds only: the dev server needs inline scripts for hot reloading.
function contentSecurityPolicy(api: string): Plugin {
  const policy = [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self'",
    "font-src 'self'",
    "img-src 'self' blob:",
    `connect-src 'self' ${api}`,
    "worker-src blob:", // the HEIC decoder runs in a worker made from a blob
    "base-uri 'none'",
    "form-action 'none'",
  ].join("; ");
  return {
    name: "content-security-policy",
    apply: "build",
    transformIndexHtml: () => [
      { tag: "meta", attrs: { "http-equiv": "Content-Security-Policy", content: policy }, injectTo: "head-prepend" },
    ],
  };
}

export default defineConfig(({ mode }) => {
  const api = loadEnv(mode, process.cwd()).VITE_API_BASE ?? "https://api.github.com";
  return {
    base,
    plugins: [react(), contentSecurityPolicy(api)],
    // Inlined assets become data: URLs, which the policy blocks.
    build: { assetsInlineLimit: 0, chunkSizeWarningLimit: 3500 },
    test: { include: ["tests/**/*.test.ts"] },
  };
});
