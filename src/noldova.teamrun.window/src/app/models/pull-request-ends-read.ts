/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class PullRequestEndsRead {
  public readonly failure: string | null;
  public readonly nextAt: number | null;

  public constructor(failure: string | null, nextAt: number | null) {
    this.failure = failure;
    this.nextAt = nextAt;
  }
}
