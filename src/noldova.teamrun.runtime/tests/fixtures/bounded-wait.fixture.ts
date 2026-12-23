/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class BoundedWait {
  private static readonly LIMIT: number = 10_000;

  public static async endAsync<T>(work: Promise<T>): Promise<T> {
    const over = new AbortController();
    try {
      return await Promise.race([work, BoundedWait.refuseLateAsync(over.signal)]);
    }
    finally {
      over.abort();
    }
  }

  private static async refuseLateAsync(over: AbortSignal): Promise<never> {
    const end = performance.now() + BoundedWait.LIMIT;
    while (!over.aborted && performance.now() < end)
      await new Promise(resolve => setImmediate(resolve));
    throw new Error(`The work didn't end within ${BoundedWait.LIMIT} ms.`);
  }
}
