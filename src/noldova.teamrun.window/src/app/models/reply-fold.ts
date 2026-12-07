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

  public withNewFolds(wanted: ReplyFold, lastKey: number): ReplyFold {
    const added = [...wanted.foldedKeys].filter(t => t > lastKey);

    return !this.isLastTextOnly || !wanted.isLastTextOnly || added.length === 0 ? this : new ReplyFold(true, new Set([...this.foldedKeys, ...added]));
  }
}
