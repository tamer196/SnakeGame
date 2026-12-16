import { createHash } from "node:crypto";
import { fileURLToPath, URL } from "node:url";
import { defineConfig, type Plugin } from "vite";

// Content Security Policy of the GitHub Pages build only (`vite build --mode pages`), so the
// desktop and mobile builds stay untouched. All sites share the origin tamer196.github.io:
// no third-party requests, no service worker, and no 'unsafe-eval' (main.ts imports
// "pixi.js/unsafe-eval", so Pixi needs none). worker-src blob: is for Pixi's image decoding.
const PAGES_CSP =
  "default-src 'self'; script-src 'self'{INLINE}; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; " +
  "font-src 'self' data:; media-src 'self' blob:; connect-src 'self' data: blob:; worker-src blob:; " +
  "frame-src 'none'; object-src 'none'; base-uri 'self'; form-action 'none'";

/** Inject the CSP as the first thing in <head>; the inline boot script is allowed by its hash. */
function pagesCsp(): Plugin {
  return {
    name: "pages-csp",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      handler(html, ctx) {
        if (ctx.server) return html;
        const hashes = [...html.matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(
          // The HTML parser turns CRLF into LF before the browser hashes the script text.
          (m) => ` 'sha256-${createHash("sha256").update((m[1] ?? "").replace(/\r\n?/g, "\n")).digest("base64")}'`,
        );
        const csp = PAGES_CSP.replace("{INLINE}", hashes.join(""));
        return html.replace(
          /<meta charset="UTF-8"\s*\/?>/i,
          (charset) => `${charset}\n    <meta http-equiv="Content-Security-Policy" content="${csp}" />`,
        );
      },
    },
  };
}

export default defineConfig(({ mode }) => ({
  // Relative base so the same build works from a web server, from a
  // Capacitor WebView (capacitor:// scheme), from Electron (file://) and from the
  // GitHub Pages sub-path /SnakeGame/.
  base: "./",
  plugins: mode === "pages" ? [pagesCsp()] : [],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  build: {
    target: "es2022",
    sourcemap: true,
    // The game is one bundle plus PixiJS; splitting buys nothing and costs a
    // round trip on a mobile connection, where cold start is what matters.
    rollupOptions: {
      output: {
        manualChunks: {
          pixi: ["pixi.js"],
        },
      },
    },
  },
  // Unit tests only: the Playwright flows in e2e/ run under their own runner.
  test: {
    include: ["tests/**/*.spec.ts"],
  },
  server: {
    host: true, // expose on the LAN so a real phone can load it
    port: 5173,
  },
}));
