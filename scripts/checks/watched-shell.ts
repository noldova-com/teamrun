/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IWatchedShell } from "./interfaces/i-watched-shell.ts";

export class WatchedShell implements IWatchedShell {
  public readonly pid: number | undefined;
  public readonly readyAsync: Promise<boolean>;
  private readonly stopping: () => void;

  public constructor(pid: number | undefined, readyAsync: Promise<boolean>, stopping: () => void) {
    this.pid = pid;
    this.readyAsync = readyAsync;
    this.stopping = stopping;
  }

  public stop(): void {
    this.stopping();
  }
}
