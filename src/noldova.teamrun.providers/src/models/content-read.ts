/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ContentRead {
  public readonly path: string;
  public readonly isLiteral: boolean;
  public readonly isStart: boolean;
  public readonly isEnd: boolean;

  public constructor(path: string, isLiteral: boolean, isStart: boolean, isEnd: boolean) {
    this.path = path;
    this.isLiteral = isLiteral;
    this.isStart = isStart;
    this.isEnd = isEnd;
  }
}
