/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { statSync } from "node:fs";

import { BoundedCommand } from "./bounded-command.ts";

export class ProcessControl {
  public static isRunning(pid: number): boolean {
    try {
      process.kill(pid, 0);
      return true;
    }
    catch (error) {
      return !(error instanceof Error && "code" in error && error.code === "ESRCH");
    }
  }

  public static startedBefore(pid: number, file: string): boolean {
    const result = BoundedCommand.run("ps", ["-o", "lstart=", "-p", String(pid)], { encoding: "utf8", env: { ...process.env, LC_ALL: "C" } });
    const started = Date.parse((result.stdout ?? "").trim());
    return Number.isFinite(started) && started <= statSync(file).mtimeMs;
  }

  public static stop(pid: number): void {
    try {
      process.kill(pid, "SIGKILL");
    }
    catch (error) {
      if (ProcessControl.isRunning(pid))
        throw error;
    }
  }

  public static stopGroup(pid: number): void {
    ProcessControl.stop(-pid);
    ProcessControl.stop(pid);
  }
}
