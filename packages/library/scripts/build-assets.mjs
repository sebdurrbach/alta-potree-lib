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
const eptWorker = await readFile(
  path.join(packageRoot, "src/ept-worker.js"),
  "utf8",
);
const copcWorker = await readFile(
  path.join(packageRoot, "src/copc-worker.js"),
  "utf8",
);
const copcBundle = await readFile(
  path.join(repositoryRoot, "libs/copc/index.js"),
  "utf8",
);
const zstdBundle = await readFile(
  path.join(repositoryRoot, "libs/zstd-codec/bundle.js"),
  "utf8",
);
await writeFile(
  path.join(outputDirectory, "LASLAZWorker.js"),
  `${lazPerf}\n${lazWorker}`,
);
await writeFile(path.join(outputDirectory, "EPTDecoderWorker.js"), eptWorker);
await writeFile(
  path.join(outputDirectory, "EPTZstandardDecoderWorker.js"),
  `self.window = self;\nself.document = { currentScript: { src: self.location.href } };\n${zstdBundle}\n${eptWorker}`,
);
await writeFile(
  path.join(outputDirectory, "CopcDecoderWorker.js"),
  `/* Combines the upstream Copc.js bundle with the library worker adapter. */\nself.document = { currentScript: { src: self.location.href } };\n${copcBundle}\n${copcWorker}`,
);
await copyFile(
  path.join(repositoryRoot, "libs/copc/laz-perf.wasm"),
  path.join(outputDirectory, "laz-perf.wasm"),
);
await mkdir(path.join(packageRoot, "dist/licenses"), { recursive: true });
await copyFile(
  path.join(repositoryRoot, "libs/plasio/LICENSE"),
  path.join(packageRoot, "dist/licenses/plasio-MIT.txt"),
);
for (const license of [
  "copc-MIT.txt",
  "laz-perf-Apache-2.0.txt",
  "laz-perf-NOTICE.txt",
  "zstd-codec-MIT.txt",
]) {
  await copyFile(
    path.join(packageRoot, "licenses", license),
    path.join(packageRoot, "dist/licenses", license),
  );
}
