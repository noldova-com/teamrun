/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

export class SingleStep {
  public readonly sequence: number;
  public readonly title: string;
  public readonly words: string;
  public readonly ending: string;
  public readonly opens: boolean;

  public constructor(sequence: number, title: string, words: string, ending: string, opens: boolean) {
    this.sequence = sequence;
    this.title = title;
    this.words = words;
    this.ending = ending;
    this.opens = opens;
  }

  public textOf(isOpen: boolean): string {
    return isOpen || this.words.length === 0 ? this.title : `${this.title} · ${this.words}`;
  }
}
