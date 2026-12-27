/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, writeFileSync } from "node:fs";
import path from "node:path";

import { preloadRuntime } from "./runtime-preload.ts";

const file = process.env["TEAMRUN_RUNTIME_FREEZE_FILE"];
const preload = `--require "${import.meta.filename.split(path.sep).join("/")}"`;
const inherited = process.env["NODE_OPTIONS"] ?? "";

if (!Object.isUndefined(file)) {
  if (!inherited.includes(preload))
    process.env["NODE_OPTIONS"] = inherited === "" ? preload : `${inherited} ${preload}`;
  preloadRuntime(import.meta.filename);
  if (process.argv.some(t => t.endsWith("runtime-entry.js")))
    setInterval(() => {
      if (!existsSync(file))
        return;
      writeFileSync(`${file}.frozen`, "");
      while (existsSync(file))
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
    }, 50).unref();
}
