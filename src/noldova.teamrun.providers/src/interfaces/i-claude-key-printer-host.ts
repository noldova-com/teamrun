/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Writable } from "node:stream";

export interface IClaudeKeyPrinterHost {
  readonly stdout: Writable;
  exit(code: number): void;
}
