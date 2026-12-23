/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { PushLogEntry } from "./push-log-entry.js";

export class ShownPush {
  public readonly branch: string;
  public readonly commit: string | null;

  public constructor(branch: string, commit: string | null) {
    this.branch = branch;
    this.commit = commit;
  }

  public shows(entry: PushLogEntry): boolean {
    return this.branch === entry.branch && (Object.isNull(this.commit) || entry.commit.startsWith(this.commit));
  }
}
