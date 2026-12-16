import assert from "node:assert/strict";
import {
  cp,
  mkdtemp,
  readFile,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { build, createServer, preview } from "vite";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const repositoryRoot = path.resolve(root, "../..");
const configFile = path.join(root, "demo/vite.config.ts");

test(
  "development and built demos load, render, expand, report errors, and dispose",
  { timeout: 180000 },
  async () => {
    const browser = await chromium.launch({
      headless: true,
      ...(process.env.CHROME_PATH
        ? { executablePath: process.env.CHROME_PATH }
        : {}),
    });

    try {
      await build({ configFile, logLevel: "silent" });
      for (const mode of ["development", "preview"]) {
        const server =
          mode === "development"
            ? await createServer({
                configFile,
                logLevel: "silent",
                server: { port: 0 },
              })
            : await preview({
                configFile,
                logLevel: "silent",
                preview: { port: 0 },
              });
        if (mode === "development") await server.listen();
        const address = server.httpServer.address();
        assert(address && typeof address !== "string");

        try {
          const page = await browser.newPage();
          try {
            const errors = [];
            page.on("pageerror", (error) => errors.push(error.message));
            page.on("console", (message) => {
              if (message.type() === "error") errors.push(message.text());
            });
            const response = await page.goto(
              `http://127.0.0.1:${address.port}/`,
            );
            assert.equal(response.status(), 200);
            await page.waitForSelector('#render-status[data-state="ready"]');
            assert.match(
              await page.locator("#library-status").innerText(),
              /Library source loaded \(\d+ exports\)\./,
            );
            assert.equal(await page.locator("#scene canvas").count(), 1);
            assert.match(
              await page.locator("#render-status").innerText(),
              /^Root loaded: \d+ points\.$/,
            );
            const rootImage = await page.locator("#scene canvas").screenshot();
            const visibleRootPixels = await page.evaluate(async (base64) => {
              const response = await fetch(`data:image/png;base64,${base64}`);
              const image = await createImageBitmap(await response.blob());
              const canvas = document.createElement("canvas");
              canvas.width = image.width;
              canvas.height = image.height;
              const context = canvas.getContext("2d");
              context.drawImage(image, 0, 0);
              const pixels = context.getImageData(
                0,
                0,
                image.width,
                image.height,
              ).data;
              let count = 0;
              for (let i = 0; i < pixels.length; i += 4) {
                if (
                  Math.abs(pixels[i] - 16) +
                    Math.abs(pixels[i + 1] - 24) +
                    Math.abs(pixels[i + 2] - 39) >
                  24
                ) {
                  count++;
                }
              }
              image.close();
              return count;
            }, rootImage.toString("base64"));
            assert(
              visibleRootPixels > 10,
              "loaded root points should be visible",
            );

            await page.locator("#expand-button").click();
            await page.waitForFunction(() =>
              /^Expanded root: [1-9]\d* child nodes, [1-9]\d* points\.$/.test(
                document.querySelector("#render-status")?.textContent ?? "",
              ),
            );
            const expandedImage = await page
              .locator("#scene canvas")
              .screenshot();
            const changedPixels = await page.evaluate(
              async ({ before, after }) => {
                async function readPixels(base64) {
                  const response = await fetch(
                    `data:image/png;base64,${base64}`,
                  );
                  const image = await createImageBitmap(await response.blob());
                  const canvas = document.createElement("canvas");
                  canvas.width = image.width;
                  canvas.height = image.height;
                  const context = canvas.getContext("2d");
                  context.drawImage(image, 0, 0);
                  const pixels = context.getImageData(
                    0,
                    0,
                    image.width,
                    image.height,
                  ).data;
                  image.close();
                  return pixels;
                }
                const first = await readPixels(before);
                const second = await readPixels(after);
                let count = 0;
                for (let i = 0; i < first.length; i += 4) {
                  if (
                    Math.abs(first[i] - second[i]) +
                      Math.abs(first[i + 1] - second[i + 1]) +
                      Math.abs(first[i + 2] - second[i + 2]) >
                    30
                  ) {
                    count++;
                  }
                }
                return count;
              },
              {
                before: rootImage.toString("base64"),
                after: expandedImage.toString("base64"),
              },
            );
            assert(
              changedPixels > 10,
              "expansion should change rendered pixels",
            );
            assert.deepEqual(errors, []);

            await page.evaluate(() =>
              window.dispatchEvent(new Event("pagehide")),
            );
            assert.equal(await page.locator("#scene canvas").count(), 0);
            assert.equal(
              await page.locator("#render-status").getAttribute("data-state"),
              "disposed",
            );
          } finally {
            await page.close();
          }

          const failurePage = await browser.newPage();
          try {
            await failurePage.route("**/ept-data/0-0-0-0.laz", (route) =>
              route.fulfill({ status: 404, body: "missing fixture" }),
            );
            await failurePage.goto(`http://127.0.0.1:${address.port}/`);
            await failurePage.waitForSelector(
              '#render-status[data-state="error"]',
            );
            assert.match(
              await failurePage.locator("#render-status").innerText(),
              /Scene error:.*404/,
            );
            await failurePage.evaluate(() =>
              window.dispatchEvent(new Event("pagehide")),
            );
            assert.equal(await failurePage.locator("#scene canvas").count(), 0);
          } finally {
            await failurePage.close();
          }
        } finally {
          if (mode === "development") {
            await server.close();
          } else {
            await new Promise((resolve, reject) =>
              server.httpServer.close((error) =>
                error ? reject(error) : resolve(),
              ),
            );
          }
        }
      }
    } finally {
      await browser.close();
    }
  },
);

test("development demo reloads after library source changes", async () => {
  const temp = await mkdtemp(path.join(os.tmpdir(), "potree-demo-"));
  let browser;
  let server;
  const previousFixtureDirectory = process.env.POTREE_DEMO_FIXTURE_DIR;
  try {
    await cp(path.join(root, "demo"), path.join(temp, "demo"), {
      recursive: true,
      filter: (source) => source !== path.join(root, "demo/dist"),
    });
    await cp(path.join(root, "src"), path.join(temp, "src"), {
      recursive: true,
    });
    await cp(path.join(root, "package.json"), path.join(temp, "package.json"));
    await symlink(path.join(root, "dist"), path.join(temp, "dist"), "dir");
    await symlink(
      path.join(root, "node_modules"),
      path.join(temp, "node_modules"),
      "dir",
    );
    process.env.POTREE_DEMO_FIXTURE_DIR = path.join(
      repositoryRoot,
      "pointclouds/lion_takanawa_ept_laz",
    );
    server = await createServer({
      configFile: path.join(temp, "demo/vite.config.ts"),
      logLevel: "silent",
      server: { port: 0 },
    });
    await server.listen();
    browser = await chromium.launch({
      headless: true,
      ...(process.env.CHROME_PATH
        ? { executablePath: process.env.CHROME_PATH }
        : {}),
    });
    const page = await browser.newPage();
    const connected = page.waitForEvent("console", {
      predicate: (message) => message.text().includes("[vite] connected."),
    });
    const address = server.httpServer.address();
    assert(address && typeof address !== "string");
    await page.goto(`http://127.0.0.1:${address.port}/`);
    await connected;
    await page.waitForSelector('#render-status[data-state="ready"]');
    const status = await page.locator("#library-status").innerText();
    const count = Number(status.match(/\((\d+) exports\)/)?.[1]);
    assert(Number.isInteger(count));
    const entry = path.join(temp, "src/index.ts");
    const original = await readFile(entry, "utf8");
    await writeFile(
      entry,
      `${original}\nexport const demoHotReloadProbe = true;\n`,
    );
    await page.waitForFunction(
      (expected) =>
        document
          .querySelector("#library-status")
          ?.textContent?.includes(`(${expected} exports)`),
      count + 1,
    );
  } finally {
    if (browser) await browser.close();
    if (server) await server.close();
    if (previousFixtureDirectory === undefined) {
      delete process.env.POTREE_DEMO_FIXTURE_DIR;
    } else {
      process.env.POTREE_DEMO_FIXTURE_DIR = previousFixtureDirectory;
    }
    await rm(temp, { recursive: true, force: true });
  }
});
