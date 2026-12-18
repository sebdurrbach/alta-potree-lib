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
  let activeSessionMetadata = 0;
  let maxSessionMetadata = 0;
  const contentTypes = {
    ".bin": "application/octet-stream",
    ".hrc": "application/octet-stream",
    ".js": "application/json",
    ".las": "application/octet-stream",
    ".laz": "application/octet-stream",
  };
  const server = createServer(async (request, response) => {
    const requestUrl = new URL(request.url, "http://localhost");
    const pathname = requestUrl.pathname;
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
      if (requestUrl.searchParams.has("session")) {
        activeSessionMetadata++;
        maxSessionMetadata = Math.max(
          maxSessionMetadata,
          activeSessionMetadata,
        );
        let tracked = true;
        const untrack = () => {
          if (!tracked) return;
          tracked = false;
          activeSessionMetadata--;
        };
        response.once("finish", untrack);
        response.once("close", untrack);
      }
      const delay = Number(requestUrl.searchParams.get("delay") ?? 0);
      if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
      const range = request.headers.range?.match(/^bytes=(\d+)-(\d+)$/);
      const start = range ? Number(range[1]) : 0;
      const end = range ? Number(range[2]) : info.size - 1;
      if (range && (start < 0 || end < start || end >= info.size)) {
        response
          .writeHead(416, { "Content-Range": `bytes */${info.size}` })
          .end();
        return;
      }
      const headers = {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "Range",
        "Access-Control-Expose-Headers": "Content-Range, Accept-Ranges",
        "Accept-Ranges": "bytes",
        "Content-Length": end - start + 1,
        "Content-Type":
          contentTypes[path.extname(file)] ?? "application/octet-stream",
      };
      if (range)
        headers["Content-Range"] = `bytes ${start}-${end}/${info.size}`;
      response.writeHead(range ? 206 : 200, headers);
      createReadStream(file, range ? { start, end } : undefined).pipe(response);
    } catch (error) {
      response.writeHead(error.code === "ENOENT" ? 404 : 500).end();
    }
  });
  server.maxSessionMetadataConcurrency = () => maxSessionMetadata;
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return server;
}

test(
  "packed point-cloud loaders decode supported formats with lifecycle ownership",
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
          "--prefer-offline",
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
        `import { loadPointCloud, PointCloudLoadError, PointCloudSession } from "@sebdurrbach/alta-potree-lib";
import lazWorkerUrl from "@sebdurrbach/alta-potree-lib/workers/LASLAZWorker.js?url";
        import eptWorkerUrl from "@sebdurrbach/alta-potree-lib/workers/EPTDecoderWorker.js?url";
        import eptZstandardWorkerUrl from "@sebdurrbach/alta-potree-lib/workers/EPTZstandardDecoderWorker.js?url";
        import copcWorkerUrl from "@sebdurrbach/alta-potree-lib/workers/CopcDecoderWorker.js?url";
        import lazPerfWasmUrl from "@sebdurrbach/alta-potree-lib/workers/laz-perf.wasm?url";
import { Points } from "three";

const origin = new URLSearchParams(location.search).get("origin");
const results = {};
        const resolvedAssets = new Set();
        function resolveAsset({ kind, url }) {
  if (kind === "points" && url.pathname.endsWith("/r0.bin")) {
    resolvedAssets.add("poc-child.bin");
  }
          if (kind !== "decoder") return url;
          const filename = url.pathname.split("/").pop();
          const assets = {
            "LASLAZWorker.js": lazWorkerUrl,
            "EPTDecoderWorker.js": eptWorkerUrl,
            "EPTZstandardDecoderWorker.js": eptZstandardWorkerUrl,
            "CopcDecoderWorker.js": copcWorkerUrl,
            "laz-perf.wasm": lazPerfWasmUrl
          };
          if (!assets[filename]) throw new Error("Unmapped decoder asset: " + filename);
          resolvedAssets.add(filename);
          return assets[filename];
        }
        function resolveSessionAsset(asset) {
          const resolved = resolveAsset(asset);
          if (asset.kind === "decoder") return resolved;
          const marked = new URL(resolved);
          marked.searchParams.set("nodeQueueProbe", "1");
          return marked;
        }
try {
          for (const [name, folder, metadataFile] of [
            ["binary", "lion_takanawa", "cloud.js"],
            ["las", "lion_takanawa_las", "cloud.js"],
            ["laz", "lion_takanawa_laz", "cloud.js"],
            ["eptBinary", "lion_takanawa_ept_bin", "ept.json"],
            ["eptLaz", "lion_takanawa_ept_laz", "ept.json"],
            ["eptZstandard", "lion_takanawa_ept_zst", "ept.json"],
            ["copc", null, "lion_takanawa.copc.laz"]
  ]) {
            results.current = name;
            const url = folder
              ? new URL("/pointclouds/" + folder + "/" + metadataFile, origin)
              : new URL("/pointclouds/" + metadataFile, origin);
    const cloud = await loadPointCloud(
              url,
              { assetUrl: resolveAsset }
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
    let children = [];
    let ownedNodes = [cloud];
    if ([
      "binary", "las", "laz", "eptBinary", "eptLaz",
      "eptZstandard", "copc"
    ].includes(name)) {
      const [firstChildren, secondChildren] = await Promise.all([
        cloud.loadChildren(),
        cloud.loadChildren()
      ]);
      children = firstChildren;
      if (firstChildren.length !== secondChildren.length ||
          firstChildren.some((node, index) => node !== secondChildren[index])) {
        throw new Error(name + " duplicated concurrent child loads");
      }
      const child = children.find((node) => node.pointCount > 0);
      if (!child || !(child instanceof Points) ||
          child.geometry.getAttribute("position").count !== child.pointCount ||
          child.pointCount <= 0) {
        throw new Error(name + " failed to load a valid child node");
      }
      let grandchildren = [];
      if (["binary", "las", "laz"].includes(name)) {
        grandchildren = await child.loadChildren();
        if (!grandchildren.length ||
            grandchildren.some((node) => !(node instanceof Points))) {
          throw new Error(name + " failed to load grandchildren");
        }
      }
      ownedNodes = [cloud, ...children, ...grandchildren];
    }
    let geometryDisposals = 0;
    let materialDisposals = 0;
    for (const node of ownedNodes) {
      node.geometry.addEventListener("dispose", () => geometryDisposals++);
      node.material.addEventListener("dispose", () => materialDisposals++);
    }
    if (name === "binary") cloud.remove(children[0]);
    cloud.dispose();
    cloud.dispose();
    results[name] = {
      points: cloud.pointCount,
      sameThree: cloud instanceof Points,
      childCount: children.length,
      loadedNodeCount: ownedNodes.length,
      childUsesThree: children.every((node) => node instanceof Points),
      geometryDisposals,
      materialDisposals
    };
  }
  delete results.current;

  try {
    await loadPointCloud(new URL("/unsupported/metadata.json", origin));
    throw new Error("unsupported format unexpectedly loaded");
  } catch (error) {
    if (!(error instanceof PointCloudLoadError) ||
        error.stage !== "unsupported-format") throw error;
    results.unsupportedStage = error.stage;
  }

  try {
    await loadPointCloud(new URL("/unsupported-ept/ept.json", origin));
    throw new Error("unsupported EPT data type unexpectedly loaded");
  } catch (error) {
    if (!(error instanceof PointCloudLoadError) ||
        error.stage !== "unsupported-format") throw error;
    results.unsupportedEptStage = error.stage;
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

  const nodeCancellationCloud = await loadPointCloud(
    new URL("/pointclouds/lion_takanawa/cloud.js", origin),
    {
      assetUrl: ({ kind, url }) => {
        if (kind !== "points" || !url.pathname.endsWith("/r0.bin")) return url;
        const delayed = new URL(url);
        delayed.searchParams.set("delay", "500");
        return delayed;
      }
    }
  );
  const nodeCancellation = nodeCancellationCloud.loadChildren();
  setTimeout(() => nodeCancellationCloud.dispose(), 50);
  try {
    await nodeCancellation;
    throw new Error("node request cancellation unexpectedly resolved");
  } catch (error) {
    if (!(error instanceof PointCloudLoadError) || error.stage !== "cancelled") throw error;
    results.nodeCancellation = error.stage;
  }

  const nodeSignalController = new AbortController();
  const nodeSignalCloud = await loadPointCloud(
    new URL("/pointclouds/lion_takanawa/cloud.js", origin),
    {
      signal: nodeSignalController.signal,
      assetUrl: ({ kind, url }) => {
        if (kind !== "points" || !url.pathname.endsWith("/r0.bin")) return url;
        const delayed = new URL(url);
        delayed.searchParams.set("delay", "500");
        return delayed;
      }
    }
  );
  const nodeSignalCancellation = nodeSignalCloud.loadChildren();
  setTimeout(() => nodeSignalController.abort(), 50);
  try {
    await nodeSignalCancellation;
    throw new Error("node signal cancellation unexpectedly resolved");
  } catch (error) {
    if (!(error instanceof PointCloudLoadError) || error.stage !== "cancelled") throw error;
    results.nodeSignalCancellation = error.stage;
  }
  nodeSignalCloud.dispose();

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

    const eptWorkerController = new AbortController();
    const eptWorkerCancellation = loadPointCloud(
      new URL("/pointclouds/lion_takanawa_ept_bin/ept.json", origin),
      {
        signal: eptWorkerController.signal,
        assetUrl: ({ kind, url }) => {
          if (kind === "decoder" && url.pathname.endsWith("EPTDecoderWorker.js")) {
            setTimeout(() => eptWorkerController.abort(), 50);
            return new URL("/never-worker.js", location.href);
          }
          return resolveAsset({ kind, url });
        }
      }
    );
    try {
      await eptWorkerCancellation;
      throw new Error("EPT worker cancellation unexpectedly resolved");
    } catch (error) {
      if (!(error instanceof PointCloudLoadError) || error.stage !== "cancelled") throw error;
      results.eptWorkerCancellation = error.stage;
    }

    const eptHierarchyCloud = await loadPointCloud(
      new URL("/pointclouds/lion_takanawa_ept_bin/ept.json", origin),
      {
        assetUrl: ({ kind, url }) => {
          if (kind === "hierarchy") {
            const resolved = new URL(url);
            resolved.searchParams.set("pagingTest", "1");
            if (resolved.pathname.endsWith("/1-0-0-0.json")) {
              resolved.searchParams.set("delay", "500");
            }
            return resolved;
          }
          return resolveAsset({ kind, url });
        }
      }
    );
    const eptHierarchyCancellation = eptHierarchyCloud.loadChildren();
    setTimeout(() => eptHierarchyCloud.dispose(), 50);
    try {
      await eptHierarchyCancellation;
      throw new Error("EPT hierarchy page cancellation unexpectedly resolved");
    } catch (error) {
      if (!(error instanceof PointCloudLoadError) || error.stage !== "cancelled") throw error;
      results.eptHierarchyCancellation = error.stage;
    }

    const eptNodeCloud = await loadPointCloud(
      new URL("/pointclouds/lion_takanawa_ept_bin/ept.json", origin),
      {
        assetUrl: ({ kind, url }) => {
          if (
            kind === "points" &&
            url.pathname.endsWith("/1-0-0-0.bin")
          ) {
            const delayed = new URL(url);
            delayed.searchParams.set("delay", "500");
            return delayed;
          }
          return resolveAsset({ kind, url });
        }
      }
    );
    const eptNodeCancellation = eptNodeCloud.loadChildren();
    setTimeout(() => eptNodeCloud.dispose(), 50);
    try {
      await eptNodeCancellation;
      throw new Error("EPT node request cancellation unexpectedly resolved");
    } catch (error) {
      if (!(error instanceof PointCloudLoadError) || error.stage !== "cancelled") throw error;
      results.eptNodeCancellation = error.stage;
    }

    const session = new PointCloudSession({
      maxConcurrentLoads: 1,
      maxConcurrentNodeLoads: 2,
      maxQueuedNodeLoads: 64
    });
    const sessionClouds = await Promise.all([
      session.loadPointCloud(new URL(
        "/pointclouds/lion_takanawa/cloud.js?delay=100&session=1&nodeQueueProbe=1",
        origin
      )),
      session.loadPointCloud(new URL(
        "/pointclouds/lion_takanawa_las/cloud.js?delay=100&session=1&nodeQueueProbe=1",
        origin
      )),
      session.loadPointCloud(
        new URL("/pointclouds/lion_takanawa_ept_bin/ept.json?nodeQueueProbe=1", origin),
        { assetUrl: resolveSessionAsset }
      ),
      session.loadPointCloud(
        new URL("/pointclouds/lion_takanawa_ept_laz/ept.json?nodeQueueProbe=1", origin),
        { assetUrl: resolveSessionAsset }
      ),
      session.loadPointCloud(
        new URL("/pointclouds/lion_takanawa.copc.laz?nodeQueueProbe=1", origin),
        { assetUrl: resolveSessionAsset }
      )
    ]);
    const [duplicateSessionFirst, duplicateSessionSecond] = await Promise.all([
      sessionClouds[0].loadChildren(),
      sessionClouds[0].loadChildren()
    ]);
    results.sessionDuplicateNodeLoads =
      duplicateSessionFirst.length === duplicateSessionSecond.length &&
      duplicateSessionFirst.every(
        (node, index) => node === duplicateSessionSecond[index]
      );
    const sessionChildren = await Promise.all(
      sessionClouds.map((cloud) => cloud.loadChildren())
    );
    const sessionOwnedNodes = [...sessionClouds, ...sessionChildren.flat()];
    let sessionGeometryDisposals = 0;
    let sessionMaterialDisposals = 0;
    for (const cloud of sessionOwnedNodes) {
      cloud.geometry.addEventListener("dispose", () => sessionGeometryDisposals++);
      cloud.material.addEventListener("dispose", () => sessionMaterialDisposals++);
    }
    session.dispose();
    session.dispose();
    results.sessionDisposal = {
      count: sessionOwnedNodes.length,
      geometryDisposals: sessionGeometryDisposals,
      materialDisposals: sessionMaterialDisposals
    };

    const saturatedSession = new PointCloudSession({
      maxConcurrentNodeLoads: 1,
      maxQueuedNodeLoads: 1
    });
    const saturatedCloud = await saturatedSession.loadPointCloud(
      new URL("/pointclouds/lion_takanawa/cloud.js", origin)
    );
    try {
      await saturatedCloud.loadChildren();
      throw new Error("saturated node queue unexpectedly accepted expansion");
    } catch (error) {
      if (!(error instanceof PointCloudLoadError) ||
          error.stage !== "capacity") throw error;
      results.nodeQueueCapacity = error.stage;
    }
    results.nodeQueueCapacityChildren = saturatedCloud.children.length;
    saturatedSession.dispose();

    const cancelledNodeSession = new PointCloudSession({
      maxConcurrentNodeLoads: 1,
      maxQueuedNodeLoads: 16
    });
    const cancelledNodeCloud = await cancelledNodeSession.loadPointCloud(
      new URL("/pointclouds/lion_takanawa/cloud.js", origin),
      {
        assetUrl: ({ kind, url }) => {
          const filename = url.pathname.split("/").pop() ?? "";
          if (
            kind !== "points" ||
            filename.length !== 6 ||
            !filename.startsWith("r") ||
            !filename.endsWith(".bin")
          ) {
            return url;
          }
          const delayed = new URL(url);
          delayed.searchParams.set("delay", "250");
          return delayed;
        }
      }
    );
    const cancelledNodeExpansion = cancelledNodeCloud.loadChildren();
    setTimeout(() => cancelledNodeSession.dispose(), 50);
    try {
      await cancelledNodeExpansion;
      throw new Error("session disposal unexpectedly resolved node expansion");
    } catch (error) {
      if (!(error instanceof PointCloudLoadError) ||
          error.stage !== "cancelled") throw error;
      results.queuedNodeCancellation = error.stage;
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
    results.nodesAfterQueuedCancellation = cancelledNodeCloud.children.length;

    const closingSession = new PointCloudSession({ maxConcurrentLoads: 1 });
    const slowSessionUrl = new URL(
      "/pointclouds/lion_takanawa/cloud.js?delay=500",
      origin
    );
    const closingLoad = closingSession.loadPointCloud(slowSessionUrl);
    setTimeout(() => closingSession.dispose(), 50);
    try {
      await closingLoad;
      throw new Error("session disposal unexpectedly resolved an active load");
    } catch (error) {
      if (!(error instanceof PointCloudLoadError) || error.stage !== "cancelled") throw error;
      results.sessionCancellation = error.stage;
    }

    try {
      new PointCloudSession({ maxConcurrentLoads: 0 });
      throw new Error("invalid session concurrency unexpectedly accepted");
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      results.invalidSessionLimit = true;
    }
    try {
      new PointCloudSession({ maxQueuedNodeLoads: -1 });
      throw new Error("invalid node queue capacity unexpectedly accepted");
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      results.invalidNodeQueueLimit = true;
    }
    new PointCloudSession({ maxQueuedNodeLoads: 0 }).dispose();
    results.zeroNodeQueueLimit = true;
    results.resolvedAssets = [...resolvedAssets].sort();
} catch (error) {
  const causes = [];
  for (let cause = error; cause; cause = cause.cause) {
    causes.push(cause instanceof Error ? cause.stack : String(cause));
  }
  results.error = results.current + ": " + causes.join("\\nCaused by: ");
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
      const rangeRequests = [];
      const copcRequests = [];
      let nodeQueueProbeActive = 0;
      let nodeQueueProbePeak = 0;
      const completeNodeQueueProbe = (request) => {
        if (new URL(request.url()).searchParams.has("nodeQueueProbe")) {
          nodeQueueProbeActive--;
        }
      };
      page.on("request", (request) => {
        if (request.headers().range) rangeRequests.push(request.url());
        if (
          new URL(request.url()).pathname.endsWith("lion_takanawa.copc.laz")
        ) {
          copcRequests.push(Boolean(request.headers().range));
        }
        if (new URL(request.url()).searchParams.has("nodeQueueProbe")) {
          nodeQueueProbeActive++;
          nodeQueueProbePeak = Math.max(
            nodeQueueProbePeak,
            nodeQueueProbeActive,
          );
        }
      });
      page.on("requestfinished", completeNodeQueueProbe);
      page.on("requestfailed", completeNodeQueueProbe);
      await page.route("**/unsupported-ept/ept.json", (route) =>
        route.fulfill({
          contentType: "application/json",
          body: JSON.stringify({
            dataType: "unsupported",
            hierarchyType: "json",
          }),
        }),
      );
      await page.route("**/ept-hierarchy/0-0-0-0.json", async (route) => {
        const requestUrl = new URL(route.request().url());
        if (requestUrl.searchParams.get("pagingTest") !== "1") {
          await route.continue();
          return;
        }
        await route.fulfill({
          contentType: "application/json",
          body: JSON.stringify({
            "0-0-0-0": 35091,
            "1-0-0-0": -1,
          }),
        });
      });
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
      for (const format of [
        "binary",
        "las",
        "laz",
        "eptBinary",
        "eptLaz",
        "eptZstandard",
        "copc",
      ]) {
        assert(result[format].points > 0);
        assert.equal(result[format].sameThree, true);
        assert.equal(
          result[format].geometryDisposals,
          result[format].loadedNodeCount,
        );
        assert.equal(
          result[format].materialDisposals,
          result[format].loadedNodeCount,
        );
        assert.equal(result[format].childUsesThree, true);
        assert(result[format].childCount > 0);
      }
      assert.equal(result.unsupportedStage, "unsupported-format");
      assert.equal(result.unsupportedEptStage, "unsupported-format");
      assert.equal(result.metadataCancellation, "cancelled");
      assert.equal(result.hierarchyCancellation, "cancelled");
      assert.equal(result.nodeCancellation, "cancelled");
      assert.equal(result.nodeSignalCancellation, "cancelled");
      assert.equal(result.workerCancellation, "cancelled");
      assert.equal(result.eptWorkerCancellation, "cancelled");
      assert.equal(result.eptHierarchyCancellation, "cancelled");
      assert.equal(result.eptNodeCancellation, "cancelled");
      assert(result.sessionDisposal.count > 2);
      assert.equal(
        result.sessionDisposal.geometryDisposals,
        result.sessionDisposal.count,
      );
      assert.equal(
        result.sessionDisposal.materialDisposals,
        result.sessionDisposal.count,
      );
      assert.equal(result.sessionCancellation, "cancelled");
      assert.equal(result.invalidSessionLimit, true);
      assert.equal(result.invalidNodeQueueLimit, true);
      assert.equal(result.zeroNodeQueueLimit, true);
      assert.equal(result.sessionDuplicateNodeLoads, true);
      assert.equal(result.nodeQueueCapacity, "capacity");
      assert.equal(result.nodeQueueCapacityChildren, 0);
      assert.equal(result.queuedNodeCancellation, "cancelled");
      assert.equal(result.nodesAfterQueuedCancellation, 0);
      assert.equal(fixtureServer.maxSessionMetadataConcurrency(), 1);
      assert(
        rangeRequests.length > 0,
        "COPC loader did not request byte ranges",
      );
      assert(
        nodeQueueProbePeak <= 2 && nodeQueueProbePeak > 0,
        `session node expansion request peak was ${nodeQueueProbePeak}`,
      );
      assert(
        copcRequests.filter(Boolean).length > 1,
        "COPC child loading did not request additional byte ranges",
      );
      assert(copcRequests.length > 0 && copcRequests.every(Boolean));
      for (const asset of [
        "CopcDecoderWorker.js",
        "EPTDecoderWorker.js",
        "EPTZstandardDecoderWorker.js",
        "LASLAZWorker.js",
        "laz-perf.wasm",
      ]) {
        assert(
          result.resolvedAssets.includes(asset),
          `asset not resolved: ${asset}`,
        );
      }
      assert(result.resolvedAssets.includes("poc-child.bin"));
      const declaration = await readFile(
        path.join(
          consumer,
          "node_modules/@sebdurrbach/alta-potree-lib/dist/index.d.ts",
        ),
        "utf8",
      );
      assert.match(declaration, /loadPointCloud/);
      assert.match(declaration, /PointCloudLoadError/);
      assert.match(declaration, /PointCloudSession/);
      assert.match(declaration, /PointCloudNode/);
      assert.match(declaration, /maxConcurrentNodeLoads/);
      assert.match(declaration, /maxQueuedNodeLoads/);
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
