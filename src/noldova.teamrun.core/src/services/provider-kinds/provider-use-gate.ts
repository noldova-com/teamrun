/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

export class ProviderUseGate {
  private readonly uses: Map<string, number> = new Map();
  private readonly updates: Map<string, PromiseWithResolvers<void>> = new Map();
  private readonly idle: Map<string, Set<() => void>> = new Map();

  public isHeld(kind: string): boolean {
    return this.updates.has(kind);
  }

  public isUsed(kind: string): boolean {
    return this.uses.has(kind);
  }

  public async enterAsync(kind: string, signal: AbortSignal): Promise<Disposable> {
    for (let update = this.updates.get(kind); !Object.isUndefined(update) && !signal.aborted; update = this.updates.get(kind))
      await ProviderUseGate.untilAsync(update.promise, signal);
    signal.throwIfAborted();
    return this.use(kind);
  }

  public use(kind: string): Disposable {
    this.uses.set(kind, (this.uses.get(kind) ?? 0) + 1);
    let isOver = false;
    return {
      [Symbol.dispose]: (): void => {
        if (isOver)
          return;
        isOver = true;
        const left = (this.uses.get(kind) ?? 1) - 1;
        if (left > 0) {
          this.uses.set(kind, left);
          return;
        }
        this.uses.delete(kind);
        const waiting = [...this.idle.get(kind) ?? []];
        this.idle.delete(kind);
        for (const listener of waiting)
          listener();
      }
    };
  }

  public hold(kind: string): Disposable {
    const update = Promise.withResolvers<void>();
    this.updates.set(kind, update);
    return {
      [Symbol.dispose]: (): void => {
        if (this.updates.get(kind) === update)
          this.updates.delete(kind);
        update.resolve();
      }
    };
  }

  public async holdWhenIdleAsync(kind: string, signal: AbortSignal): Promise<Disposable> {
    while (this.isUsed(kind) && !signal.aborted) {
      const ended = Promise.withResolvers<void>();
      const listeners = this.idle.get(kind) ?? new Set();
      this.idle.set(kind, listeners.add(ended.resolve));
      await ProviderUseGate.untilAsync(ended.promise, signal);
      listeners.delete(ended.resolve);
    }
    signal.throwIfAborted();
    return this.hold(kind);
  }

  private static async untilAsync(promise: Promise<void>, signal: AbortSignal): Promise<void> {
    const aborted = Promise.withResolvers<void>();
    signal.addEventListener("abort", () => aborted.resolve(), { once: true });
    await Promise.race([promise, aborted.promise]);
  }
}
