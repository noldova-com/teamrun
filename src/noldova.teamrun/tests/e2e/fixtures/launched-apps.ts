/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

import "@noldova/context.core";

import { BoundedCommand } from "./bounded-command.ts";

export class LaunchedApps {
  public static readonly FOLDER: string = path.resolve(import.meta.dirname, "..", "..", "..", "..", "..", "_build", "e2e", "launched-apps");

  public static add(pid: number, folder: string = LaunchedApps.FOLDER): void {
    mkdirSync(folder, { recursive: true });
    writeFileSync(path.join(folder, String(pid)), String.empty);
  }

  public static remove(pid: number, folder: string = LaunchedApps.FOLDER): void {
    rmSync(path.join(folder, String(pid)), { force: true });
  }

  public static endLeftovers(folder: string = LaunchedApps.FOLDER): readonly number[] {
    if (!existsSync(folder))
      return [];
    const leftovers = readdirSync(folder).filter(t => /^\d+$/.test(t)).map(t => [Number(t), path.join(folder, t)] as const)
      .filter(([pid, file]) => LaunchedApps.isRunning(pid) && LaunchedApps.startedBefore(pid, file)).map(([pid]) => pid);
    for (const pid of leftovers)
      LaunchedApps.end(pid);
    rmSync(folder, { recursive: true, force: true });
    return leftovers;
  }

  private static isRunning(pid: number): boolean {
    try {
      process.kill(pid, 0);
      return true;
    }
    catch (error) {
      return !(error instanceof Error && "code" in error && error.code === "ESRCH");
    }
  }

  private static startedBefore(pid: number, file: string): boolean {
    const result = BoundedCommand.run("ps", ["-o", "lstart=", "-p", String(pid)], { encoding: "utf8", env: { ...process.env, LC_ALL: "C" } });
    const started = Date.parse(result.stdout.trim());
    return Number.isFinite(started) && started <= statSync(file).mtimeMs;
  }

  private static end(pid: number): void {
    for (const target of [-pid, pid])
      try {
        process.kill(target, "SIGKILL");
      }
      catch (error) {
        if (!(error instanceof Error && "code" in error && error.code === "ESRCH"))
          throw error;
      }
  }
}
