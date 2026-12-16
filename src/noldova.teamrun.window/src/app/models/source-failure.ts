/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class SourceFailure {
  public readonly text: string;
  public readonly retry: (() => void) | null;

  public constructor(text: string, retry: (() => void) | null) {
    this.text = text;
    this.retry = retry;
  }
}
