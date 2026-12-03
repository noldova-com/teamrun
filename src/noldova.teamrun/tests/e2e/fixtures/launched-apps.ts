/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

import "@noldova/context.core";

import { ProcessControl } from "./process-control.ts";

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
    const leftovers = readdirSync(folder).filter(t => /^\d+$/.test(t) && ProcessControl.isRunning(Number(t)) && ProcessControl.startedBefore(Number(t), path.join(folder, t)))
      .map(t => Number(t));
    for (const pid of leftovers)
      ProcessControl.stopGroup(pid);
    rmSync(folder, { recursive: true, force: true });
    return leftovers;
  }
}
