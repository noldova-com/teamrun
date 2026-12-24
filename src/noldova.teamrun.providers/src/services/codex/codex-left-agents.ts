/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { CodexTerminals } from "./codex-terminals.js";

export class CodexLeftAgents {
  public readonly stopped: Promise<void>;
  private readonly terminals: CodexTerminals;
  private readonly threadIds: readonly string[];

  public constructor(terminals: CodexTerminals, threadIds: readonly string[], stopped: Promise<void>) {
    this.terminals = terminals;
    this.threadIds = threadIds;
    this.stopped = stopped;
  }

  public async stopAll(settled: Promise<unknown>, timeout: number): Promise<void> {
    if (this.threadIds.length > 0) {
      await settled;
      await this.terminals.cleanAsync(this.threadIds, timeout);
    }
    await this.stopped;
  }
}
