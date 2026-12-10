/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IPermissionDecider, PermissionAnswer, PermissionAsk } from "@noldova/teamrun.core";

export class FakePermissionRun implements IPermissionDecider {
  public readonly asks: PermissionAsk[] = [];
  private readonly answer: PermissionAnswer | null;
  private readonly abort: AbortController | null;
  private readonly held: PromiseWithResolvers<void> = Promise.withResolvers();
  private isHeld: boolean = false;

  public constructor(answer: PermissionAnswer | null, abort: AbortController | null = null) {
    this.answer = answer;
    this.abort = abort;
  }

  public hold(): void {
    this.isHeld = true;
  }

  public release(): void {
    this.held.resolve();
  }

  public async decideAsync(ask: PermissionAsk, signal: AbortSignal): Promise<PermissionAnswer | null> {
    this.asks.push(ask);
    if (this.isHeld) {
      const stopped = Promise.withResolvers<void>();
      signal.addEventListener("abort", () => stopped.resolve(), { once: true });
      await Promise.race([this.held.promise, stopped.promise]);
    }
    if (signal.aborted)
      return null;
    if (!Object.isNull(this.abort))
      this.abort.abort();
    return this.answer;
  }
}
