/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { writeSync } from "node:fs";

import "@noldova/context.core";

export class Wait {
  private static readonly POLL_INTERVAL: number = 10;
  private static readonly TIMEOUT: number = 5000;
  private static readonly STANDARD_ERROR: number = 2;
  private static readonly open: Set<() => string> = new Set();

  static {
    process.once("exit", code => {
      if (code !== 0)
        for (const describe of Wait.open)
          writeSync(Wait.STANDARD_ERROR, `A test still waited: ${describe()}\n`);
    });
  }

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

  public static async reachAsync(condition: () => boolean | Promise<boolean>, missing: string | (() => string)): Promise<void> {
    await Wait.namedAsync(missing, async () => {
      while (!await condition())
        await Wait.delay(Wait.POLL_INTERVAL);
    });
  }

  public static async namedAsync<T>(step: string | (() => string), work: () => Promise<T>): Promise<T> {
    const describe = (): string => Object.isString(step) ? step : step();
    Wait.open.add(describe);
    try {
      return await work();
    }
    finally {
      Wait.open.delete(describe);
    }
  }

  public static async forAsync(condition: () => boolean): Promise<void> {
    while (!condition())
      await Wait.delay(Wait.POLL_INTERVAL);
  }

  public static delay(milliseconds: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, milliseconds));
  }
}
