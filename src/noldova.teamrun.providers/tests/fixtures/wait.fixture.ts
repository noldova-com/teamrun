/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

export class Wait {
  private static readonly POLL_INTERVAL: number = 10;
  private static readonly TIMEOUT: number = 5000;

  public static async until(condition: () => boolean, failure: string | (() => string), timeout: number = Wait.TIMEOUT): Promise<void> {
    const deadline = Date.now() + timeout;
    while (!condition()) {
      if (Date.now() > deadline)
        throw new Error(Object.isString(failure) ? failure : failure());
      await new Promise(resolve => setTimeout(resolve, Wait.POLL_INTERVAL));
    }
  }

  public static async untilAsync(condition: () => Promise<boolean>, failure: string, timeout: number = Wait.TIMEOUT): Promise<void> {
    const deadline = Date.now() + timeout;
    while (!await condition()) {
      if (Date.now() > deadline)
        throw new Error(failure);
      await Wait.delay(Wait.POLL_INTERVAL);
    }
  }

  public static async within<T>(work: Promise<T>, milliseconds: number, failure: () => string): Promise<T> {
    let bound: NodeJS.Timeout | undefined;
    try {
      return await Promise.race([work, new Promise<never>((_resolve, reject) => {
        bound = setTimeout(() => reject(new Error(failure())), milliseconds);
      })]);
    }
    finally {
      clearTimeout(bound);
    }
  }

  public static async untilOrSettled(condition: () => boolean, work: Promise<unknown>): Promise<void> {
    let settled = false;
    void work.then(() => { settled = true; }, () => { settled = true; });
    while (!condition() && !settled)
      await Wait.delay(Wait.POLL_INTERVAL);
  }

  public static async forAsync(condition: () => boolean): Promise<void> {
    while (!condition())
      await Wait.delay(Wait.POLL_INTERVAL);
  }

  public static delay(milliseconds: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, milliseconds));
  }
}
