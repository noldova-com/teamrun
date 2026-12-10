/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

export class GitHubAccountAsks {
  private readonly pending: Map<string, Promise<boolean | null>> = new Map();

  public async joinAsync(chatId: string, login: string, signal: AbortSignal, ask: () => Promise<boolean | null>): Promise<boolean> {
    const key = `${chatId}\n${login}`;
    while (!signal.aborted) {
      const running = this.pending.get(key);
      const asking = Object.isUndefined(running) ? this.start(key, ask) : running;
      const answer = await GitHubAccountAsks.untilStoppedAsync(asking, signal);
      if (!Object.isNull(answer))
        return answer;
      if (Object.isUndefined(running))
        return false;
    }
    return false;
  }

  private start(key: string, ask: () => Promise<boolean | null>): Promise<boolean | null> {
    const asking = ask().finally(() => {
      if (this.pending.get(key) === asking)
        this.pending.delete(key);
    });
    this.pending.set(key, asking);
    return asking;
  }

  private static async untilStoppedAsync(asking: Promise<boolean | null>, signal: AbortSignal): Promise<boolean | null> {
    const stopped = Promise.withResolvers<null>();
    const done = new AbortController();
    signal.addEventListener("abort", () => stopped.resolve(null), { once: true, signal: done.signal });
    try {
      return await Promise.race([asking, stopped.promise]);
    }
    finally {
      done.abort();
    }
  }
}
