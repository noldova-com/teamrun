/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { PushLogEntry } from "./push-log-entry.js";

export class PushLog {
  public readonly entries: readonly PushLogEntry[];
  public readonly unread: readonly string[];

  public constructor(entries: readonly PushLogEntry[], unread: readonly string[]) {
    this.entries = [...entries];
    this.unread = [...unread];
  }
}
