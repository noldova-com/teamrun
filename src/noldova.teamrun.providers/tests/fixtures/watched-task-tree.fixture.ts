/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

import type { FakeTaskTreeMode } from "./fake-task-tree.fixture.js";
import { RealProgram } from "./real-program.fixture.js";

export class WatchedTaskTree {
  public static start(pidFile: string, depth: number, mode: FakeTaskTreeMode = "follow"): RealProgram {
    return new RealProgram(spawn(process.execPath, [fileURLToPath(new URL("./fake-task-tree.fixture.js", import.meta.url)), pidFile, String(depth), mode],
      { cwd: fileURLToPath(new URL(".", import.meta.url)), stdio: ["ignore", "ignore", "pipe"] }));
  }
}
