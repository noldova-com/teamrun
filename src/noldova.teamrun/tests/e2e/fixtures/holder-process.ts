/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ChildProcess } from "node:child_process";

import "@noldova/context.core";

export class HolderProcess {
  private static readonly HOLD: string = "setInterval(() => undefined, 1000)";

  public static scriptOf(stdio: "ignore" | "inherit", isTermIgnored: boolean): string {
    return `const child = require("node:child_process").spawn(process.execPath, ["-e", ${JSON.stringify(HolderProcess.HOLD)}], { stdio: "${stdio}" });
require("node:fs").writeFileSync(process.argv[1], String(child.pid));
${isTermIgnored ? "process.on(\"SIGTERM\", () => undefined);" : String.empty}
${HolderProcess.HOLD};`;
  }

  public static pidOf(child: ChildProcess): number {
    if (Object.isUndefined(child.pid))
      throw new Error("The process didn't start.");
    return child.pid;
  }
}
