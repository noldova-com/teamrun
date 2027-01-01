/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Readable, Writable } from "node:stream";

export interface IVoiceProgramHost {
  readonly stdin: Readable;
  readonly stdout: Writable;
  exit(): void;
}
