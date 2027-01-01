/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class PullRequestLookUp {
  public readonly number: number;
  public readonly isOpen: boolean;
  public readonly isEnded: boolean;
  public readonly failure: string | null;

  public constructor(number: number, isOpen: boolean, isEnded: boolean, failure: string | null = null) {
    this.number = number;
    this.isOpen = isOpen;
    this.isEnded = isEnded;
    this.failure = failure;
  }
}
