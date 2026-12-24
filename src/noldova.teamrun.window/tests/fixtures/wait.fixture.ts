/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { HeldPageClock } from "./held-page-clock.fixture";
import "./zz-each.fixture";
import type { PageTime } from "./page-time.fixture";

export class Wait {
  private static readonly POLL_INTERVAL: number = 1;
  private static readonly TIMEOUT: number = 1_000;
  private static readonly SETTLE_TIMEOUT: number = 10_000;
  private static readonly SHORTEST_CAP: number = 10_000;
  private static readonly CAP_MARGIN: number = 2_000;
  private static readonly MUTATIONS: MutationObserverInit = { attributes: true, characterData: true, childList: true, subtree: true };

  public static async until<T>(check: () => T | Promise<T>, options: { readonly timeout?: number; readonly page?: PageTime } = {}): Promise<T> {
    const timeout = options.timeout ?? Wait.TIMEOUT;
    const clock = new HeldPageClock(options.page);
    const fail = (error: unknown): () => T => {
      if (!clock.hasPassed(timeout))
        throw error;
      return () => {
        throw error;
      };
    };
    const attempt = (): (() => T) | Promise<() => T> => {
      try {
        const checked = clock.run(check);
        return checked instanceof Promise ? checked.then((t: T) => () => t, fail) : () => checked;
      }
      catch (error: unknown) {
        return fail(error);
      }
    };
    try {
      const end = await vi.waitFor<() => T>(attempt, { timeout: Math.max(Wait.SHORTEST_CAP, timeout + Wait.CAP_MARGIN), interval: Wait.POLL_INTERVAL });
      return end();
    }
    catch (error: unknown) {
      throw clock.explain(error);
    }
    finally {
      clock.stop();
    }
  }

  public static async grown(read: () => string | null | undefined, words: string): Promise<void> {
    for (let length = 1; length <= words.length; length++)
      await Wait.until(() => expect(read()).toContain(words.slice(0, length)));
  }

  public static async typed(read: () => string | null | undefined, words: string): Promise<void> {
    await Wait.grown(read, words);
    await Wait.until(() => expect(read()).toBe(words));
  }

  public static changed(check: () => void, options: { readonly timeout?: number } = {}): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      const attempt = (fail: (error: unknown) => void): void => {
        try {
          check();
        }
        catch (error: unknown) {
          fail(error);
          return;
        }
        stop();
        resolve();
      };
      const observer = new MutationObserver(() => attempt(() => undefined));
      const timer = setTimeout(() => attempt(error => {
        stop();
        reject(error);
      }), options.timeout ?? Wait.SETTLE_TIMEOUT);
      const stop = (): void => {
        observer.disconnect();
        clearTimeout(timer);
      };
      observer.observe(document, Wait.MUTATIONS);
      attempt(() => undefined);
    });
  }

  public static async settled<T>(work: Promise<T>, what: string, options: { readonly timeout?: number } = {}): Promise<T> {
    const timeout = options.timeout ?? Wait.SETTLE_TIMEOUT;
    const failure = new Error(`${what} did not happen within ${timeout} ms.`);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const bound = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(failure), timeout);
    });
    try {
      return await Promise.race([work, bound]);
    }
    finally {
      clearTimeout(timer);
    }
  }
}
