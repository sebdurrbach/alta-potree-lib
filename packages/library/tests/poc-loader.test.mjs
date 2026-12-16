import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createReadStream } from "node:fs";
import {
  mkdtemp,
  mkdir,
  readFile,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { createServer } from "node:http";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { build, preview } from "vite";

const libraryRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const repositoryRoot = path.resolve(libraryRoot, "../..");
const npm = process.platform === "win32" ? "npm.cmd" : "npm";

function run(args, cwd) {
  return execFileSync(npm, args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
}

async function serveFixtures() {
  const contentTypes = {
    ".bin": "application/octet-stream",
    ".hrc": "application/octet-stream",
    ".js": "application/json",
    ".las": "application/octet-stream",
    ".laz": "application/octet-stream",
  };
  const server = createServer(async (request, response) => {
    const pathname = new URL(request.url, "http://localhost").pathname;
    const file = path.resolve(
      repositoryRoot,
      `.${decodeURIComponent(pathname)}`,
    );
    if (!file.startsWith(`${repositoryRoot}${path.sep}`)) {
      response.writeHead(403).end();
      return;
    }

    try {
      const info = await stat(file);
      if (!info.isFile()) {
        response.writeHead(404).end();
        return;
      }
      const delay = Number(
        new URL(request.url, "http://localhost").searchParams.get("delay") ?? 0,
      );
      if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
      response.writeHead(200, {
        "Access-Control-Allow-Origin": "*",
        "Content-Length": info.size,
        "Content-Type":
          contentTypes[path.extname(file)] ?? "application/octet-stream",
      });
      createReadStream(file).pipe(response);
    } catch (error) {
      response.writeHead(error.code === "ENOENT" ? 404 : 500).end();
    }
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return server;
}

test(
  "packed POC loaders decode binary, LAS and LAZ with lifecycle ownership",
  { timeout: 180000 },
  async () => {
    const temp = await mkdtemp(path.join(os.tmpdir(), "potree-poc-loader-"));
    let browser;
    let appServer;
    let fixtureServer;
    try {
      const pack = JSON.parse(
        run(["pack", "--json", "--pack-destination", temp], libraryRoot),
      )[0];
      const packedFiles = pack.files.map((file) => file.path);
      assert(packedFiles.includes("dist/index.d.ts"));
      assert(packedFiles.includes("dist/workers/LASLAZWorker.js"));
      assert(packedFiles.includes("dist/licenses/plasio-MIT.txt"));

      const threePack = JSON.parse(
        run(
          [
            "pack",
            "--json",
            "--pack-destination",
            temp,
            path.join(libraryRoot, "node_modules/three"),
          ],
          libraryRoot,
        ),
      )[0];
      const threeTypesPack = JSON.parse(
        run(
          [
            "pack",
            "--json",
            "--pack-destination",
            temp,
            path.join(libraryRoot, "node_modules/@types/three"),
          ],
          libraryRoot,
        ),
      )[0];
      const consumer = path.join(temp, "consumer");
      await mkdir(path.join(consumer, "public"), { recursive: true });
      await writeFile(
        path.join(consumer, "package.json"),
        JSON.stringify({ private: true, type: "module" }),
      );
      run(
        [
          "install",
          "--offline",
          "--ignore-scripts",
          "--no-audit",
          "--no-fund",
          path.join(temp, pack.filename),
          path.join(temp, threePack.filename),
          path.join(temp, threeTypesPack.filename),
        ],
        consumer,
      );
      await writeFile(
        path.join(consumer, "index.html"),
        '<script type="module" src="/main.js"></script>',
      );
      await writeFile(
        path.join(consumer, "public/never-worker.js"),
        "self.onmessage = () => {};",
      );
      await writeFile(
        path.join(consumer, "main.js"),
        `import { loadPointCloud, PointCloudLoadError } from "@sebdurrbach/alta-potree-lib";
import lazWorkerUrl from "@sebdurrbach/alta-potree-lib/workers/LASLAZWorker.js?url";
import { Points } from "three";

const origin = new URLSearchParams(location.search).get("origin");
const results = {};
try {
  for (const [name, folder] of [
    ["binary", "lion_takanawa"],
    ["las", "lion_takanawa_las"],
    ["laz", "lion_takanawa_laz"],
  ]) {
    const cloud = await loadPointCloud(
      new URL("/pointclouds/" + folder + "/cloud.js", origin),
      name === "laz"
        ? { assetUrl: ({ kind, url }) => kind === "decoder" ? lazWorkerUrl : url }
        : undefined
    );
    if (!(cloud instanceof Points) || cloud.pointCount <= 0 ||
        cloud.geometry.getAttribute("position").count !== cloud.pointCount) {
      throw new Error(name + " returned invalid Three.js points");
    }
    const positions = cloud.geometry.getAttribute("position");
    const bounds = cloud.geometry.boundingBox;
    for (let point = 0; point < positions.count; point++) {
      for (let axis = 0; axis < 3; axis++) {
        const coordinate = positions.getComponent(point, axis);
        if (coordinate < bounds.min.getComponent(axis) - 0.01 ||
            coordinate > bounds.max.getComponent(axis) + 0.01) {
          throw new Error(name + " returned positions outside local bounds");
        }
      }
    }
    let geometryDisposals = 0;
    let materialDisposals = 0;
    cloud.geometry.addEventListener("dispose", () => geometryDisposals++);
    cloud.material.addEventListener("dispose", () => materialDisposals++);
    cloud.dispose();
    cloud.dispose();
    results[name] = {
      points: cloud.pointCount,
      sameThree: cloud instanceof Points,
      geometryDisposals,
      materialDisposals
    };
  }

  try {
    await loadPointCloud(new URL("/unsupported/ept.json", origin));
    throw new Error("unsupported format unexpectedly loaded");
  } catch (error) {
    if (!(error instanceof PointCloudLoadError) ||
        error.stage !== "unsupported-format") throw error;
    results.unsupportedStage = error.stage;
  }

  const metadataController = new AbortController();
  const delayedMetadata = new URL("/pointclouds/lion_takanawa/cloud.js", origin);
  delayedMetadata.searchParams.set("delay", "500");
  const metadataCancellation = loadPointCloud(delayedMetadata, {
    signal: metadataController.signal
  });
  setTimeout(() => metadataController.abort(), 50);
  try {
    await metadataCancellation;
    throw new Error("metadata cancellation unexpectedly resolved");
  } catch (error) {
    if (!(error instanceof PointCloudLoadError) || error.stage !== "cancelled") throw error;
    results.metadataCancellation = error.stage;
  }

  const hierarchyController = new AbortController();
  const hierarchyCancellation = loadPointCloud(
    new URL("/pointclouds/lion_takanawa/cloud.js", origin),
    {
      signal: hierarchyController.signal,
      assetUrl: ({ kind, url }) => {
        if (kind !== "hierarchy") return url;
        const delayed = new URL(url);
        delayed.searchParams.set("delay", "500");
        setTimeout(() => hierarchyController.abort(), 50);
        return delayed;
      }
    }
  );
  try {
    await hierarchyCancellation;
    throw new Error("hierarchy cancellation unexpectedly resolved");
  } catch (error) {
    if (!(error instanceof PointCloudLoadError) || error.stage !== "cancelled") throw error;
    results.hierarchyCancellation = error.stage;
  }

  const workerController = new AbortController();
  const workerCancellation = loadPointCloud(
    new URL("/pointclouds/lion_takanawa_laz/cloud.js", origin),
    {
      signal: workerController.signal,
      assetUrl: ({ kind, url }) => {
        if (kind !== "decoder") return url;
        setTimeout(() => workerController.abort(), 50);
        return new URL("/never-worker.js", location.href);
      }
    }
  );
  try {
    await workerCancellation;
    throw new Error("worker cancellation unexpectedly resolved");
  } catch (error) {
    if (!(error instanceof PointCloudLoadError) || error.stage !== "cancelled") throw error;
    results.workerCancellation = error.stage;
  }
} catch (error) {
  const causes = [];
  for (let cause = error; cause; cause = cause.cause) {
    causes.push(cause instanceof Error ? cause.stack : String(cause));
  }
  results.error = causes.join("\\nCaused by: ");
}
document.body.textContent = JSON.stringify(results);
`,
      );

      fixtureServer = await serveFixtures();
      const fixtureAddress = fixtureServer.address();
      assert(fixtureAddress && typeof fixtureAddress !== "string");
      await build({ root: consumer, configFile: false, logLevel: "silent" });
      appServer = await preview({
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
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("console", (message) => {
        if (message.type() === "error") errors.push(message.text());
      });
      const appAddress = appServer.httpServer.address();
      assert(appAddress && typeof appAddress !== "string");
      await page.goto(
        `http://127.0.0.1:${appAddress.port}/?origin=${encodeURIComponent(
          `http://127.0.0.1:${fixtureAddress.port}`,
        )}`,
      );
      await page.waitForFunction(
        () => document.body.textContent?.startsWith("{"),
        null,
        { timeout: 45000 },
      );
      const result = JSON.parse(await page.locator("body").innerText());
      assert.equal(result.error, undefined, result.error);
      for (const format of ["binary", "las", "laz"]) {
        assert(result[format].points > 0);
        assert.equal(result[format].sameThree, true);
        assert.equal(result[format].geometryDisposals, 1);
        assert.equal(result[format].materialDisposals, 1);
      }
      assert.equal(result.unsupportedStage, "unsupported-format");
      assert.equal(result.metadataCancellation, "cancelled");
      assert.equal(result.hierarchyCancellation, "cancelled");
      assert.equal(result.workerCancellation, "cancelled");
      const declaration = await readFile(
        path.join(
          consumer,
          "node_modules/@sebdurrbach/alta-potree-lib/dist/index.d.ts",
        ),
        "utf8",
      );
      assert.match(declaration, /loadPointCloud/);
      assert.match(declaration, /PointCloudLoadError/);
      assert.deepEqual(errors, [], errors.join("\n"));
    } finally {
      if (browser) await browser.close();
      if (appServer) {
        await new Promise((resolve, reject) =>
          appServer.httpServer.close((error) =>
            error ? reject(error) : resolve(),
          ),
        );
      }
      if (fixtureServer) {
        await new Promise((resolve, reject) =>
          fixtureServer.close((error) => (error ? reject(error) : resolve())),
        );
      }
      await rm(temp, { recursive: true, force: true });
    }
  },
);
