/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ReplyFold {
  public readonly isLastTextOnly: boolean;
  public readonly foldedKeys: ReadonlySet<number>;

  public constructor(isLastTextOnly: boolean, foldedKeys: ReadonlySet<number>) {
    this.isLastTextOnly = isLastTextOnly;
    this.foldedKeys = foldedKeys;
  }
}
