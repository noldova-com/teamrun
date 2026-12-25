/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ToolReading } from "../tool-reading.ts";

export interface IShellListing {
  readonly pid: number | undefined;
  readAsync(signal: AbortSignal): Promise<ToolReading>;
  stop(): void;
}
