/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class PullRequestEndsRead {
  public readonly failure: string | null;
  public readonly isDue: boolean;

  public constructor(failure: string | null, isDue: boolean) {
    this.failure = failure;
    this.isDue = isDue;
  }
}
