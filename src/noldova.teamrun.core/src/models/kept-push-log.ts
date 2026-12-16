/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { PushLogFile } from "./push-log-file.js";
import type { PushLogLine } from "./push-log-line.js";

export class KeptPushLog {
  public readonly file: PushLogFile;
  public readonly lines: readonly PushLogLine[];

  public constructor(file: PushLogFile, lines: readonly PushLogLine[]) {
    this.file = file;
    this.lines = [...lines];
  }
}
