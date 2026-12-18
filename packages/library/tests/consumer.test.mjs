import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { build, preview } from "vite";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const npm = process.platform === "win32" ? "npm.cmd" : "npm";

function run(command, args, cwd) {
  return execFileSync(command, args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
}

test(
  "packed scaffold and representative assets work in a browser consumer",
  { timeout: 120000 },
  async () => {
    const temp = await mkdtemp(path.join(os.tmpdir(), "potree-library-"));
    let browser;
    let server;
    try {
      const pack = JSON.parse(
        run(npm, ["pack", "--json", "--pack-destination", temp], root),
      )[0];
      const names = pack.files.map((file) => file.path);
      assert(names.includes("dist/index.js"));
      assert(names.includes("dist/index.d.ts"));
      assert(names.includes("LICENSE"));
      assert(
        !names.some(
          (name) =>
            name.startsWith("demo/") ||
            name.startsWith(".project/") ||
            name.includes("copilot-instructions"),
        ),
      );

      const spike = path.join(temp, "asset-spike");
      await mkdir(spike);
      await build({
        configFile: false,
        logLevel: "silent",
        build: {
          lib: {
            entry: path.join(root, "tests/fixtures/asset-library.js"),
            formats: ["es"],
            fileName: "index",
          },
          outDir: path.join(spike, "dist"),
          rolldownOptions: { external: ["three"] },
        },
      });
      await writeFile(
        path.join(spike, "package.json"),
        JSON.stringify({
          name: "potree-asset-spike",
          version: "0.0.0",
          type: "module",
          files: ["dist"],
          exports: "./dist/index.js",
          peerDependencies: { three: "0.187.0" },
        }),
      );
      const spikePack = JSON.parse(
        run(npm, ["pack", "--json", "--pack-destination", temp], spike),
      )[0];
      const threePack = JSON.parse(
        run(
          npm,
          [
            "pack",
            "--json",
            "--pack-destination",
            temp,
            path.join(root, "node_modules/three"),
          ],
          root,
        ),
      )[0];

      const consumer = path.join(temp, "consumer");
      await mkdir(consumer);
      await writeFile(
        path.join(consumer, "package.json"),
        JSON.stringify({ private: true, type: "module" }),
      );
      run(
        npm,
        [
          "install",
          "--prefer-offline",
          "--ignore-scripts",
          "--no-audit",
          "--no-fund",
          path.join(temp, pack.filename),
          path.join(temp, spikePack.filename),
          path.join(temp, threePack.filename),
        ],
        consumer,
      );
      await writeFile(
        path.join(consumer, "consumer.ts"),
        'import { PointCloudLodController, loadPointCloud, PointCloudSession, type PointCloudNode } from "@sebdurrbach/alta-potree-lib"; const lod = new PointCloudLodController(); const roots: readonly PointCloudNode[] = []; void [loadPointCloud, PointCloudSession, lod, roots];\n',
      );
      run(
        process.execPath,
        [
          path.join(root, "node_modules/typescript/bin/tsc"),
          "--noEmit",
          "--strict",
          "--module",
          "NodeNext",
          "--moduleResolution",
          "NodeNext",
          "consumer.ts",
        ],
        consumer,
      );
      await writeFile(
        path.join(consumer, "index.html"),
        '<script type="module" src="/main.js"></script>',
      );
      await writeFile(
        path.join(consumer, "main.js"),
        `import * as library from "@sebdurrbach/alta-potree-lib";
import { Vector3 } from "three";
import { inspectAssets } from "potree-asset-spike";
void library;
try {
  const result = await inspectAssets();
  document.body.textContent = JSON.stringify({
    workerResult: result.workerResult,
    validWasm: result.validWasm,
    hasShader: result.hasShader,
    sharedThree: result.vector instanceof Vector3
  });
} catch (error) {
  document.body.textContent = JSON.stringify({error: String(error)});
}`,
      );
      await build({ root: consumer, configFile: false, logLevel: "silent" });
      server = await preview({
        root: consumer,
        configFile: false,
        logLevel: "silent",
        preview: { host: "127.0.0.1", port: 0, strictPort: true },
      });
      browser = await chromium.launch({
        headless: true,
        ...(process.env.CHROME_PATH
          ? { executablePath: process.env.CHROME_PATH }
          : {}),
      });
      const page = await browser.newPage();
      const browserErrors = [];
      page.on("pageerror", (error) => browserErrors.push(error.message));
      page.on("console", (message) => {
        if (message.type() === "error")
          browserErrors.push(`${message.text()} ${message.location().url}`);
      });
      page.on("response", (response) => {
        if (response.status() >= 400)
          browserErrors.push(`${response.status()} ${response.url()}`);
      });
      page.on("requestfailed", (request) =>
        browserErrors.push(`${request.url()}: ${request.failure()?.errorText}`),
      );
      const address = server.httpServer.address();
      assert(address && typeof address !== "string");
      await page.goto(`http://127.0.0.1:${address.port}/`);
      await page.waitForFunction(
        () => document.body.textContent?.startsWith("{"),
        null,
        { timeout: 15000 },
      );
      const result = JSON.parse(await page.locator("body").innerText());
      assert.deepEqual(
        result,
        {
          workerResult: 42,
          validWasm: true,
          hasShader: true,
          sharedThree: true,
        },
        browserErrors.join("\n"),
      );
      const installed = JSON.parse(
        await readFile(
          path.join(consumer, "node_modules/three/package.json"),
          "utf8",
        ),
      );
      assert.equal(installed.version, "0.187.0");
    } finally {
      if (browser) await browser.close();
      if (server)
        await new Promise((resolve, reject) =>
          server.httpServer.close((error) =>
            error ? reject(error) : resolve(),
          ),
        );
      await rm(temp, { recursive: true, force: true });
    }
  },
);
