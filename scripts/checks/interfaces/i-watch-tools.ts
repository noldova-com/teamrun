/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ToolReading } from "../tool-reading.ts";
import type { IShellListing } from "./i-shell-listing.ts";
import type { IWatchedShell } from "./i-watched-shell.ts";

export interface IWatchTools {
  startShell(): IWatchedShell;
  startListing(): IShellListing;
  readStacksAsync(pid: number, signal: AbortSignal): Promise<ToolReading>;
  readLoadAsync(signal: AbortSignal): Promise<ToolReading>;
  readScansAsync(signal: AbortSignal): Promise<ToolReading>;
}
