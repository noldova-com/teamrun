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

  public async decideAsync(ask: PermissionAsk, _signal: AbortSignal): Promise<PermissionAnswer | null> {
    this.asks.push(ask);
    if (this.isHeld)
      await this.held.promise;
    if (!Object.isNull(this.abort))
      this.abort.abort();
    return this.answer;
  }
}
