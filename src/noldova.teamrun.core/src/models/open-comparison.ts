/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { OwedComparison } from "./owed-comparison.js";

export class OpenComparison {
  public readonly owed: OwedComparison;
  private readonly settled: PromiseWithResolvers<void> = Promise.withResolvers<void>();

  public constructor(owed: OwedComparison) {
    this.owed = owed;
  }

  public get ended(): Promise<void> {
    return this.settled.promise;
  }

  public end(): void {
    this.settled.resolve();
  }
}
