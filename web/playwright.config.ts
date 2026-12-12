import { defineConfig } from "@playwright/test";

/**
 * End-to-end flows for the built game, run against `vite preview`.
 * Docker: `docker compose -f ../compose.test.yaml run --rm web-e2e`.
 * The game is WebGL, so Chromium runs on SwiftShader (software) in CI.
 */
export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.e2e.ts",
  // Software WebGL renders a frame in a second or more when the machine is
  // busy, so waits are generous and every flow waits on game frames or state,
  // never on a fixed sleep.
  timeout: 120_000,
  expect: { timeout: 30_000 },
  retries: 1,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: "http://127.0.0.1:4173",
    launchOptions: {
      args: [
        "--use-gl=angle",
        "--use-angle=swiftshader",
        "--enable-unsafe-swiftshader",
        "--ignore-gpu-blocklist",
      ],
    },
  },
  webServer: {
    command: "npx vite preview --host 127.0.0.1 --port 4173 --strictPort",
    url: "http://127.0.0.1:4173",
    reuseExistingServer: !process.env["CI"],
    timeout: 60_000,
  },
});
