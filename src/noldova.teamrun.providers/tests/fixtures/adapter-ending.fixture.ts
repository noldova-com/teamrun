/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ClaudeAdapter } from "@noldova/teamrun.providers";

export class AdapterEnding implements AsyncDisposable {
  private readonly adapter: ClaudeAdapter;
  private readonly release: () => void;
  private readonly work: Promise<unknown>[] = [];

  public constructor(adapter: ClaudeAdapter, release: () => void) {
    this.adapter = adapter;
    this.release = release;
  }

  public follow<T>(work: Promise<T>): Promise<T> {
    this.work.push(work);
    void work.catch(AdapterEnding.ignore);
    return work;
  }

  public async [Symbol.asyncDispose](): Promise<void> {
    this.release();
    await this.adapter.shutdown();
    await Promise.allSettled(this.work);
  }

  private static ignore(): void {
  }
}
