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
    ProcessControl.end(ProcessControl.checked(pid));
  }

  public static stopGroup(pid: number): void {
    ProcessControl.end(-ProcessControl.checked(pid));
    ProcessControl.end(pid);
  }

  private static end(target: number): void {
    try {
      process.kill(target, "SIGKILL");
    }
    catch (error) {
      if (ProcessControl.isRunning(target))
        throw error;
    }
  }

  private static checked(pid: number): number {
    if (!Number.isSafeInteger(pid) || pid <= 1)
      throw new RangeError(`${pid} isn't the id of a program that a test started.`);
    return pid;
  }
}
