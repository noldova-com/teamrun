/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class PendingSave<T> {
  public readonly result: T;
  public readonly findFlush: () => Promise<void> | undefined;

  public constructor(result: T, findFlush: () => Promise<void> | undefined) {
    this.result = result;
    this.findFlush = findFlush;
  }
}
