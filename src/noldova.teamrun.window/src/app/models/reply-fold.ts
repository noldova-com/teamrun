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
  public readonly answers: ReadonlySet<number>;

  public constructor(isLastTextOnly: boolean, foldedKeys: ReadonlySet<number>, answers: ReadonlySet<number>) {
    this.isLastTextOnly = isLastTextOnly;
    this.foldedKeys = foldedKeys;
    this.answers = answers;
  }

  public withNewFolds(wanted: ReplyFold, lastKey: number): ReplyFold {
    const added = [...wanted.foldedKeys].filter(t => t > lastKey);

    return !this.isLastTextOnly || !wanted.isLastTextOnly || added.length === 0 && [...wanted.answers].every(t => !this.foldedKeys.has(t)) ? this
      : new ReplyFold(true, new Set([...this.foldedKeys, ...added].filter(t => !wanted.answers.has(t))), wanted.answers);
  }
}
