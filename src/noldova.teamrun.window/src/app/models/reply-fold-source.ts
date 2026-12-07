/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ReplyFold } from "./reply-fold";

export class ReplyFoldSource {
  public readonly id: string;
  public readonly fold: ReplyFold;
  public readonly isReaderAtEnd: boolean;
  public readonly lastKey: number;

  public constructor(id: string, fold: ReplyFold, isReaderAtEnd: boolean, lastKey: number) {
    this.id = id;
    this.fold = fold;
    this.isReaderAtEnd = isReaderAtEnd;
    this.lastKey = lastKey;
  }
}
