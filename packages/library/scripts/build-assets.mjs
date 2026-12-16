import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const packageRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const repositoryRoot = path.resolve(packageRoot, "../..");
const outputDirectory = path.join(packageRoot, "dist/workers");

await mkdir(outputDirectory, { recursive: true });
const lazPerf = await readFile(
  path.join(repositoryRoot, "libs/plasio/workers/laz-perf.js"),
  "utf8",
);
const lazWorker = await readFile(
  path.join(repositoryRoot, "src/workers/LazLoaderWorker.js"),
  "utf8",
);
await writeFile(
  path.join(outputDirectory, "LASLAZWorker.js"),
  `${lazPerf}\n${lazWorker}`,
);
await mkdir(path.join(packageRoot, "dist/licenses"), { recursive: true });
await copyFile(
  path.join(repositoryRoot, "libs/plasio/LICENSE"),
  path.join(packageRoot, "dist/licenses/plasio-MIT.txt"),
);
