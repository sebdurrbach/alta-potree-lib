import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer } from "node:http";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { chromium } from "playwright";

const libraryRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const repositoryRoot = path.resolve(libraryRoot, "../..");
const npmExec = process.platform === "win32" ? "npx.cmd" : "npx";

function run(args) {
  execFileSync(npmExec, args, {
    cwd: repositoryRoot,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
}

function listenForErrors(page) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(`console: ${message.text()}`);
  });
  page.on("response", (response) => {
    if (response.status() >= 400)
      errors.push(`HTTP ${response.status()}: ${response.url()}`);
  });
  page.on("requestfailed", (request) =>
    errors.push(`request failed: ${request.url()}`),
  );
  return errors;
}

async function serveRepository() {
  const contentTypes = {
    ".css": "text/css",
    ".html": "text/html",
    ".js": "text/javascript",
    ".json": "application/json",
    ".wasm": "application/wasm",
  };
  const server = createServer(async (request, response) => {
    const pathname = new URL(request.url, "http://localhost").pathname;
    const file = path.resolve(
      repositoryRoot,
      `.${decodeURIComponent(pathname)}`,
    );
    if (
      file !== repositoryRoot &&
      !file.startsWith(`${repositoryRoot}${path.sep}`)
    ) {
      response.writeHead(403).end();
      return;
    }

    try {
      const info = await stat(file);
      if (!info.isFile()) {
        response.writeHead(404).end();
        return;
      }

      const range = request.headers.range?.match(/^bytes=(\d*)-(\d*)$/);
      const start = range
        ? range[1]
          ? Number(range[1])
          : Math.max(0, info.size - Number(range[2]))
        : 0;
      const end = range
        ? range[2]
          ? Number(range[2])
          : info.size - 1
        : info.size - 1;
      if (range && (start < 0 || end < start || end >= info.size)) {
        response
          .writeHead(416, { "Content-Range": `bytes */${info.size}` })
          .end();
        return;
      }

      const headers = {
        "Accept-Ranges": "bytes",
        "Content-Length": end - start + 1,
        "Content-Type":
          contentTypes[path.extname(file)] || "application/octet-stream",
      };
      if (range)
        headers["Content-Range"] = `bytes ${start}-${end}/${info.size}`;
      response.writeHead(range ? 206 : 200, headers);
      createReadStream(file, range ? { start, end } : undefined).pipe(response);
    } catch (error) {
      response.writeHead(error.code === "ENOENT" ? 404 : 500).end();
    }
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return server;
}

test(
  "EPT binary and Zstandard loaders decode nodes and surface failures",
  { timeout: 180000 },
  async () => {
    run(["gulp", "build"]);
    run(["rollup", "-c"]);

    const server = await serveRepository();
    let browser;
    try {
      browser = await chromium.launch({
        headless: true,
        ...(process.env.CHROME_PATH
          ? { executablePath: process.env.CHROME_PATH }
          : {}),
      });
      const address = server.address();
      assert(address && typeof address !== "string");
      const origin = `http://127.0.0.1:${address.port}`;

      for (const name of [
        "ept_binary.html",
        "ept_zstandard.html",
        "ept.html",
        "copc.html",
      ]) {
        const page = await browser.newPage();
        const errors = listenForErrors(page);
        try {
          const response = await page.goto(`${origin}/examples/${name}`, {
            waitUntil: "domcontentloaded",
          });
          assert.equal(response.status(), 200);
          await page.waitForFunction(
            () => window.viewer?.scene?.pointclouds?.length === 1,
          );
          await page.waitForFunction(
            () =>
              window.viewer.scene.pointclouds[0]?.pcoGeometry?.root?.loaded ===
              true,
            null,
            { timeout: 30000 },
          );
          await page.waitForTimeout(1500);

          const state = await page.evaluate(() => {
            const root = window.viewer.scene.pointclouds[0].pcoGeometry.root;
            return {
              count: window.viewer.scene.pointclouds.length,
              numPoints: root.numPoints,
              positionCount: root.geometry.attributes.position.count,
            };
          });
          assert.equal(state.count, 1);
          assert(state.numPoints > 0);
          assert.equal(state.positionCount, state.numPoints);
          assert.deepEqual(errors, [], errors.join("\n"));
        } finally {
          await page.close();
        }
      }

      for (const failure of [
        {
          name: "binary data fetch failure",
          route: "**/ept-data/0-0-0-0.bin",
          expectedError: /HTTP 404/,
          respond: async (route) => {
            await new Promise((resolve) => setTimeout(resolve, 300));
            await route.fulfill({ status: 404, body: "missing fixture" });
          },
        },
        {
          name: "binary worker failure",
          route: "**/ept-data/0-0-0-0.bin",
          workerRoute: "**/workers/EptBinaryDecoderWorker.js",
          expectedError: /Failed to decode/,
          respond: async (route) => {
            await new Promise((resolve) => setTimeout(resolve, 300));
            await route.continue();
          },
        },
      ]) {
        const page = await browser.newPage();
        let dataRequestIntercepted = false;
        let workerRequestIntercepted = false;
        try {
          await page.route(failure.route, async (route) => {
            dataRequestIntercepted = true;
            await failure.respond(route);
          });
          if (failure.workerRoute) {
            await page.route(failure.workerRoute, async (route) => {
              workerRequestIntercepted = true;
              await route.fulfill({
                contentType: "application/javascript",
                body: 'throw new Error("forced worker failure");',
              });
            });
          }
          await page.goto(`${origin}/examples/ept_binary.html`, {
            waitUntil: "domcontentloaded",
          });
          await page.waitForFunction(
            () => window.viewer?.scene?.pointclouds?.length === 1,
          );
          await page.evaluate(() => {
            const root = window.viewer.scene.pointclouds[0].pcoGeometry.root;
            root.addEventListener("error", (event) => {
              window.loaderErrorEvent = event.error.message;
            });
          });
          try {
            await page.waitForFunction(
              () =>
                window.viewer.scene.pointclouds[0].pcoGeometry.root.loadError
                  ?.message,
              null,
              { timeout: 10000 },
            );
          } catch (error) {
            const state = await page.evaluate(() => {
              const root = window.viewer.scene.pointclouds[0].pcoGeometry.root;
              return { loaded: root.loaded, loading: root.loading };
            });
            throw new Error(
              `${failure.name}: ${error.message}; state=${JSON.stringify(state)}; dataRequestIntercepted=${dataRequestIntercepted}; workerRequestIntercepted=${workerRequestIntercepted}`,
            );
          }
          const error = await page.evaluate(() => {
            const root = window.viewer.scene.pointclouds[0].pcoGeometry.root;
            return {
              message: root.loadError.message,
              eventMessage: window.loaderErrorEvent,
              loading: root.loading,
            };
          });
          assert.match(error.message, failure.expectedError);
          assert(dataRequestIntercepted);
          if (failure.workerRoute) assert(workerRequestIntercepted);
          assert.equal(error.eventMessage, error.message);
          assert.equal(error.loading, false);
        } finally {
          await page.close();
        }
      }
    } finally {
      if (browser) await browser.close();
      await new Promise((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      );
    }
  },
);
