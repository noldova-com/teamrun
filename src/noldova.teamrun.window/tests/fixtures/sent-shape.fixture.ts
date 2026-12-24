/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

export class SentShape {
  public readonly name: string;
  public readonly next: string;
  public readonly words: string;
  public readonly width: string;
  public readonly size: string;

  public constructor(name: string, next: string, words: string, width: string = "900px", size: string = String.empty) {
    this.name = name;
    this.next = next;
    this.words = words;
    this.width = width;
    this.size = size;
  }
}
