/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class TextTry {
  public readonly headCommit: string;
  public readonly order: number;
  public readonly failures: number;
  public readonly failure: string | null;
  public readonly retryAt: number;

  public constructor(headCommit: string, order: number, failures: number = 0, failure: string | null = null, retryAt: number = 0) {
    this.headCommit = headCommit;
    this.order = order;
    this.failures = failures;
    this.failure = failure;
    this.retryAt = retryAt;
  }

  public retryNow(): TextTry {
    return new TextTry(this.headCommit, this.order, this.failures, this.failure);
  }
}
