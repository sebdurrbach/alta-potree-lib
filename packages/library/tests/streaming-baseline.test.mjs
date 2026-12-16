import assert from "node:assert/strict";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer } from "node:http";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { createServer as createViteServer } from "vite";

const libraryRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const repositoryRoot = path.resolve(libraryRoot, "../..");
const contentTypes = {
  ".js": "text/javascript",
  ".json": "application/json",
  ".laz": "application/octet-stream",
  ".wasm": "application/wasm",
};

async function serveFixtures() {
  const server = createServer(async (request, response) => {
    response.setHeader("Access-Control-Allow-Origin", "*");
    response.setHeader("Access-Control-Allow-Headers", "Range");
    response.setHeader(
      "Access-Control-Expose-Headers",
      "Content-Range, Accept-Ranges",
    );
    if (request.method === "OPTIONS") {
      response.writeHead(204).end();
      return;
    }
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
      const range = request.headers.range?.match(/^bytes=(\d+)-(\d+)$/);
      const start = range ? Number(range[1]) : 0;
      const end = range ? Number(range[2]) : info.size - 1;
      if (range && (start < 0 || end < start || end >= info.size)) {
        response
          .writeHead(416, { "Content-Range": `bytes */${info.size}` })
          .end();
        return;
      }
      response.setHeader("Accept-Ranges", "bytes");
      response.setHeader("Content-Length", end - start + 1);
      response.setHeader(
        "Content-Type",
        contentTypes[path.extname(file)] ?? "application/octet-stream",
      );
      if (range) {
        response.setHeader(
          "Content-Range",
          `bytes ${start}-${end}/${info.size}`,
        );
      }
      response.writeHead(range ? 206 : 200);
      createReadStream(file, range ? { start, end } : undefined).pipe(response);
    } catch (error) {
      response.writeHead(error.code === "ENOENT" ? 404 : 500).end();
    }
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return server;
}

function getAddress(server) {
  const address = server.address();
  assert(address && typeof address !== "string");
  return address;
}

test(
  "repeatable EPT LAZ and COPC streaming workload records performance and cleanup",
  { timeout: 180000 },
  async (context) => {
    const fixtureServer = await serveFixtures();
    const viteServer = await createViteServer({
      configFile: false,
      root: libraryRoot,
      server: {
        fs: { allow: [repositoryRoot] },
        host: "127.0.0.1",
        port: 0,
      },
    });
    let browser;
    try {
      await viteServer.listen();
      browser = await chromium.launch({
        headless: true,
        args: ["--use-gl=angle", "--use-angle=swiftshader"],
        ...(process.env.CHROME_PATH
          ? { executablePath: process.env.CHROME_PATH }
          : {}),
      });
      const appAddress = getAddress(viteServer.httpServer);
      const fixtureAddress = getAddress(fixtureServer);
      const reports = [];

      for (const dataset of ["ept-laz", "copc"]) {
        const page = await browser.newPage();
        let activeRequests = 0;
        let requestPeak = 0;
        let requestCount = 0;
        let rangeRequestCount = 0;
        const errors = [];
        await page.addInitScript(() => {
          const stats = { active: 0, created: 0, peak: 0 };
          window.__streamingBaselineWorkerStats = stats;
          const NativeWorker = window.Worker;
          window.Worker = new Proxy(NativeWorker, {
            construct(target, argumentsList) {
              const worker = Reflect.construct(target, argumentsList);
              stats.active++;
              stats.created++;
              stats.peak = Math.max(stats.peak, stats.active);
              const terminate = worker.terminate.bind(worker);
              let terminated = false;
              worker.terminate = () => {
                if (!terminated) {
                  terminated = true;
                  stats.active--;
                }
                terminate();
              };
              return worker;
            },
          });
        });
        page.on("pageerror", (error) => errors.push(error.message));
        page.on("request", (request) => {
          if (
            !request
              .url()
              .startsWith(`http://127.0.0.1:${fixtureAddress.port}/`)
          ) {
            return;
          }
          requestCount++;
          activeRequests++;
          requestPeak = Math.max(requestPeak, activeRequests);
          if (request.headers().range) rangeRequestCount++;
        });
        const completeRequest = (request) => {
          if (
            request.url().startsWith(`http://127.0.0.1:${fixtureAddress.port}/`)
          ) {
            activeRequests--;
          }
        };
        page.on("requestfinished", completeRequest);
        page.on("requestfailed", completeRequest);

        try {
          await page.goto(
            `http://127.0.0.1:${appAddress.port}/tests/fixtures/streaming-baseline.html?dataset=${dataset}&origin=${encodeURIComponent(
              `http://127.0.0.1:${fixtureAddress.port}`,
            )}`,
          );
          await page.waitForFunction(
            () => document.body.textContent?.startsWith("{"),
            null,
            { timeout: 90000 },
          );
          const result = JSON.parse(await page.locator("body").innerText());
          assert.equal(result.error, undefined, result.error);
          assert.equal(result.dataset, dataset);
          assert.equal(result.repetitionCount, 3);
          assert.equal(result.cycles.length, 3);
          for (const cycle of result.cycles) {
            assert(cycle.firstRenderedCloudMs > 0);
            assert(cycle.firstRenderedPoints > 0);
            assert(cycle.rootExpansionMs > 0);
            if (dataset === "ept-laz") {
              assert(cycle.grandchildExpansionMs > 0);
            } else {
              assert.equal(cycle.grandchildExpansionMs, null);
            }
            assert(cycle.nodeCount >= 3);
            assert(cycle.pointCount > 0);
            assert(cycle.geometryArrayBytes > 0);
            assert(cycle.renderedPoints > 0);
            assert.equal(cycle.geometryDisposals, cycle.geometryCount);
            assert.equal(cycle.materialDisposals, cycle.materialCount);
            assert.equal(cycle.rendererGeometriesAfterDispose, 0);
            assert.equal(cycle.sceneNodesAfterDispose, 0);
          }
          assert(result.frameIntervalMs.p50 > 0);
          assert(result.frameIntervalMs.p95 >= result.frameIntervalMs.p50);
          assert(result.workerCount > 0);
          assert(result.workerPeak > 0);
          assert(
            result.workerPeak <= 4,
            `${dataset} worker peak exceeded the session node-load limit`,
          );
          assert.equal(result.workersAfterRun, 0);
          assert(requestCount > 0);
          assert(requestPeak > 0);
          assert(
            requestPeak <= 4,
            `${dataset} request peak exceeded the session node-load limit`,
          );
          if (dataset === "copc") assert(rangeRequestCount > 0);
          assert.deepEqual(errors, []);

          reports.push({
            ...result,
            requests: {
              count: requestCount,
              peakConcurrent: requestPeak,
              rangeCount: rangeRequestCount,
            },
          });
        } finally {
          await page.close();
        }
      }

      context.diagnostic(
        JSON.stringify({
          environment: {
            browser: browser.version(),
            node: process.version,
            platform: `${os.platform()} ${os.release()} ${os.arch()}`,
            cpu: os.cpus()[0]?.model ?? "unknown",
            logicalCpus: os.cpus().length,
            memoryGiB: Math.round(os.totalmem() / 1024 ** 3),
            executable: process.env.CHROME_PATH ?? "Playwright default",
            renderer: "ANGLE with SwiftShader",
          },
          datasets: reports,
        }),
      );
    } finally {
      if (browser) await browser.close();
      await viteServer.close();
      await new Promise((resolve, reject) =>
        fixtureServer.close((error) => (error ? reject(error) : resolve())),
      );
    }
  },
);
