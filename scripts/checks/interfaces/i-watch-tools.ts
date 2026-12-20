/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IWatchedShell } from "./i-watched-shell.ts";

export interface IWatchTools {
  startShell(): IWatchedShell;
  readStacksAsync(pid: number, signal: AbortSignal): Promise<string>;
  readLoadAsync(signal: AbortSignal): Promise<string>;
  readScansAsync(signal: AbortSignal): Promise<string>;
}
