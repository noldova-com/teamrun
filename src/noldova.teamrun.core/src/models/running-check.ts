/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import type { CheckCandidate, WorkCheck } from "@noldova/teamrun.protocol";

export class RunningCheck {
  private readonly stopping: AbortController = new AbortController();
  private readonly ending: PromiseWithResolvers<void> = Promise.withResolvers();
  public readonly checker: CheckCandidate;
  public check: WorkCheck;

  public constructor(check: WorkCheck, checker: CheckCandidate) {
    this.checker = checker;
    this.check = check;
  }

  public get signal(): AbortSignal {
    return this.stopping.signal;
  }

  public stopAsync(): Promise<void> {
    this.stopping.abort();
    return this.ending.promise;
  }

  public end(): void {
    this.ending.resolve();
  }
}
