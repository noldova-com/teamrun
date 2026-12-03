/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type SpawnSyncOptionsWithStringEncoding, type SpawnSyncReturns, spawnSync } from "node:child_process";

export class BoundedCommand {
  public static readonly TIMEOUT: number = 60_000;

  public static run(command: string, args: readonly string[], options: SpawnSyncOptionsWithStringEncoding, limit: number = BoundedCommand.TIMEOUT): SpawnSyncReturns<string> {
    const result = spawnSync(command, args, { ...options, timeout: limit, killSignal: "SIGKILL" });
    const error = result.error;
    if (error instanceof Error && "code" in error && error.code === "ETIMEDOUT")
      throw new Error(`${[command, ...args].join(" ")} ran past its ${limit} ms and was stopped.`);
    return result;
  }
}
