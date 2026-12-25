/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class WidthWords {
  public readonly name: string;
  public readonly less: number;
  public readonly words: string;

  public constructor(name: string, less: number, words: string) {
    this.name = name;
    this.less = less;
    this.words = words;
  }
}
