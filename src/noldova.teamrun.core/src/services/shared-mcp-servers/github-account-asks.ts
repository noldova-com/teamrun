/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

export class GitHubAccountAsks {
  private readonly pending: Map<string, Promise<boolean>> = new Map();

  public async joinAsync(conversationId: string, login: string, ask: () => Promise<boolean>): Promise<boolean> {
    const key = `${conversationId}\n${login}`;
    const running = this.pending.get(key);
    if (!Object.isUndefined(running))
      return await running;
    const asking = ask();
    this.pending.set(key, asking);
    try {
      return await asking;
    }
    finally {
      this.pending.delete(key);
    }
  }
}
