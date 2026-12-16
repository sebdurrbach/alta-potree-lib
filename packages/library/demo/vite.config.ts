import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const fixtureDirectory =
  process.env.POTREE_DEMO_FIXTURE_DIR ??
  fileURLToPath(
    new URL("../../../pointclouds/lion_takanawa_ept_laz/", import.meta.url),
  );

export default defineConfig({
  root: fileURLToPath(new URL(".", import.meta.url)),
  publicDir: fixtureDirectory,
  server: { host: "127.0.0.1" },
  preview: { host: "127.0.0.1" },
});
