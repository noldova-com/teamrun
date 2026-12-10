/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { PermissionAnswer, PermissionAsk, ReplyRun } from "@noldova/teamrun.core";

export class FakePermissionRun implements Pick<ReplyRun, "onPermissionRequested"> {
  public readonly asks: PermissionAsk[] = [];
  private readonly answer: PermissionAnswer;
  private readonly abort: AbortController | null;

  public constructor(answer: PermissionAnswer, abort: AbortController | null = null) {
    this.answer = answer;
    this.abort = abort;
  }

  public onPermissionRequested(ask: PermissionAsk, _signal: AbortSignal): Promise<PermissionAnswer> {
    this.asks.push(ask);
    this.abort?.abort();
    return Promise.resolve(this.answer);
  }
}
