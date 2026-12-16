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
const configFile = path.join(root, "demo/vite.config.ts");

test("development and built demos render and expose errors", async () => {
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
      const page = await browser.newPage();
      try {
        const address = server.httpServer.address();
        assert(address && typeof address !== "string");
        const errors = [];
        page.on("pageerror", (error) => errors.push(error.message));
        page.on("console", (message) => {
          if (message.type() === "error") errors.push(message.text());
        });
        const response = await page.goto(`http://127.0.0.1:${address.port}/`);
        assert.equal(response.status(), 200);
        await page.waitForSelector('#render-status[data-state="ready"]');
        assert.match(
          await page.locator("#library-status").innerText(),
          /Library source loaded .* scaffold does not yet load point clouds/,
        );
        assert.equal(await page.locator("#scene canvas").count(), 1);
        const screenshot = await page.locator("#scene canvas").screenshot();
        const coloredPixels = await page.evaluate(async (base64) => {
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
            if (pixels[i] < 150 && pixels[i + 1] > 120 && pixels[i + 2] > 120)
              count++;
          }
          image.close();
          return count;
        }, screenshot.toString("base64"));
        assert(coloredPixels > 10, "synthetic points should be visible");
        assert.deepEqual(errors, []);

        await page.evaluate(() => {
          window.dispatchEvent(
            new ErrorEvent("error", { message: "demo failure" }),
          );
        });

        assert.match(
          await page.locator("#render-status").innerText(),
          /Scene error: demo failure/,
        );
        assert.equal(
          await page.locator("#render-status").getAttribute("data-state"),
          "error",
        );
      } finally {
        await page.close();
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
});

test("development demo reloads after library source changes", async () => {
  const temp = await mkdtemp(path.join(os.tmpdir(), "potree-demo-"));
  let browser;
  let server;
  try {
    await cp(path.join(root, "demo"), path.join(temp, "demo"), {
      recursive: true,
      filter: (source) => source !== path.join(root, "demo/dist"),
    });
    await cp(path.join(root, "src"), path.join(temp, "src"), {
      recursive: true,
    });
    await cp(path.join(root, "package.json"), path.join(temp, "package.json"));
    await symlink(
      path.join(root, "node_modules"),
      path.join(temp, "node_modules"),
      "dir",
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
    await rm(temp, { recursive: true, force: true });
  }
});
