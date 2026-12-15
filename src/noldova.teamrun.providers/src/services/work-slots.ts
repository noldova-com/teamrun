/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Resources } from "../resources.js";

export class WorkSlots {
  readonly #waiting: PromiseWithResolvers<void>[] = [];
  #free: number;

  public constructor(limit: number) {
    this.#free = limit;
  }

  public async takeAsync(signal: AbortSignal | null): Promise<Disposable> {
    if (!Object.isNull(signal))
      signal.throwIfAborted();
    if (this.#free === 0)
      await this.waitAsync(signal);
    else
      this.#free -= 1;
    return { [Symbol.dispose]: (): void => this.release() };
  }

  private async waitAsync(signal: AbortSignal | null): Promise<void> {
    const turn = Promise.withResolvers<void>();
    this.#waiting.push(turn);
    if (Object.isNull(signal))
      return turn.promise;
    const withdraw = (): void => {
      const index = this.#waiting.indexOf(turn);
      if (index < 0)
        return;
      this.#waiting.splice(index, 1);
      turn.reject(signal.reason);
    };
    signal.addEventListener(Resources.abortEvent, withdraw, { once: true });
    try {
      await turn.promise;
    }
    finally {
      signal.removeEventListener(Resources.abortEvent, withdraw);
    }
  }

  private release(): void {
    const next = this.#waiting.shift();
    if (Object.isUndefined(next))
      this.#free += 1;
    else
      next.resolve();
  }
}
