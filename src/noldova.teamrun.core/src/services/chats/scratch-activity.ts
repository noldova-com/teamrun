/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Resources } from "../../resources.js";

export class ScratchActivity {
  private readonly users: Map<string, number> = new Map();
  private readonly cleanings: Map<string, Promise<void>> = new Map();
  private waiting: AbortController = new AbortController();

  public async enterAsync(chatId: string, signal: AbortSignal = this.waiting.signal): Promise<() => void> {
    for (let cleaning = this.cleanings.get(chatId); !Object.isUndefined(cleaning) && !signal.aborted; cleaning = this.cleanings.get(chatId))
      await ScratchActivity.endedOrAbortedAsync(cleaning, signal);
    this.users.set(chatId, (this.users.get(chatId) ?? 0) + 1);
    let isIn = true;
    return () => {
      if (!isIn)
        return;
      isIn = false;
      const left = (this.users.get(chatId) ?? 0) - 1;
      if (left > 0)
        this.users.set(chatId, left);
      else
        this.users.delete(chatId);
    };
  }

  public isUsed(chatId: string): boolean {
    return this.users.has(chatId);
  }

  public tryClean(chatId: string): (() => void) | null {
    if (this.users.has(chatId) || this.cleanings.has(chatId))
      return null;
    const { promise, resolve } = Promise.withResolvers<void>();
    this.cleanings.set(chatId, promise);
    return () => {
      this.cleanings.delete(chatId);
      resolve();
    };
  }

  public releaseWaiting(): void {
    const waiting = this.waiting;
    this.waiting = new AbortController();
    waiting.abort();
  }

  private static async endedOrAbortedAsync(cleaning: Promise<void>, signal: AbortSignal): Promise<void> {
    const { promise, resolve } = Promise.withResolvers<void>();
    const abort = (): void => resolve();
    signal.addEventListener(Resources.abortEvent, abort, { once: true });
    try {
      await Promise.race([cleaning, promise]);
    }
    finally {
      signal.removeEventListener(Resources.abortEvent, abort);
    }
  }
}
