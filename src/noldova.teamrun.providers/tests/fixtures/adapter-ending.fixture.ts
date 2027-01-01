/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ITurnListener, TurnOutcome, TurnResult, type WakeTurn } from "@noldova/teamrun.core";
import { ObservedSettings } from "@noldova/teamrun.protocol";
import type { ClaudeAdapter } from "@noldova/teamrun.providers";

export class AdapterEnding implements AsyncDisposable {
  private readonly adapter: ClaudeAdapter;
  private readonly release: () => void;
  private readonly work: Promise<unknown>[] = [];
  private readonly wakes: WakeTurn[] = [];

  public constructor(adapter: ClaudeAdapter, release: () => void) {
    this.adapter = adapter;
    this.release = release;
  }

  public follow<T>(work: Promise<T>): Promise<T> {
    this.work.push(work);
    void work.catch(AdapterEnding.ignore);
    return work;
  }

  public followWake(wake: WakeTurn, target: ITurnListener): Promise<TurnResult> {
    this.wakes.push(wake);
    return this.follow(wake.follow(target, new AbortController().signal));
  }

  public async [Symbol.asyncDispose](): Promise<void> {
    this.release();
    await this.adapter.shutdown();
    for (const wake of this.wakes)
      wake.end(new TurnResult(TurnOutcome.Interrupted, null, new ObservedSettings("claude", null, null, null), null));
    await Promise.allSettled(this.work);
  }

  private static ignore(): void {
  }
}
