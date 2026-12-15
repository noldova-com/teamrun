/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Resources } from "../../resources.js";

export class CommandText {
  private readonly text: string;
  private readonly found: (readonly string[])[] = [];
  private words: string[] = [];
  private word: string = String.empty;
  private isRedirected: boolean = false;
  private count: number = 0;

  public constructor(text: string) {
    this.text = text;
    let index = 0;
    while (index < text.length)
      index = this.readAt(index);
    this.endCommand();
  }

  public get commands(): readonly (readonly string[])[] {
    return this.found;
  }

  public get reads(): number {
    return this.count;
  }

  private readAt(index: number): number {
    this.count++;
    const mark = this.text.charAt(index);
    if (mark === Resources.backslash)
      return this.readEscaped(index);
    if (Resources.quoteMarks.includes(mark))
      return this.readQuoted(index, mark);
    if (Resources.commandEnds.includes(mark))
      this.endCommand();
    else if (Resources.redirectMarks.includes(mark))
      this.redirect();
    else if (Resources.blankPattern.test(mark))
      this.endWord();
    else
      this.word += mark;
    return index + 1;
  }

  private readEscaped(index: number): number {
    const next = this.text.charAt(index + 1);
    if (next === Resources.lineSeparator) {
      this.endWord();
      return index + 2;
    }
    this.word += CommandText.unescape(next);
    return index + 2;
  }

  private readQuoted(start: number, quote: string): number {
    let quoted = String.empty;
    let index = start + 1;
    while (index < this.text.length && this.text.charAt(index) !== Resources.lineSeparator) {
      this.count++;
      const mark = this.text.charAt(index);
      if (mark === quote) {
        this.word += quoted;
        return index + 1;
      }
      const next = this.text.charAt(index + 1);
      const isEscape = mark === Resources.backslash && quote === Resources.quoteMarks[0] && next !== Resources.lineSeparator;
      quoted += isEscape ? CommandText.unescape(next) : mark;
      index += isEscape ? 2 : 1;
    }
    return start + 1;
  }

  private static unescape(mark: string): string {
    return Resources.escapableMarks.includes(mark) ? mark : Resources.backslash + mark;
  }

  private redirect(): void {
    if (Resources.descriptorPattern.test(this.word))
      this.word = String.empty;
    this.endWord();
    this.isRedirected = true;
  }

  private endWord(): void {
    if (!this.isRedirected && this.word.length > 0)
      this.words.push(this.word);
    this.word = String.empty;
  }

  private endCommand(): void {
    this.endWord();
    if (this.words.length > 0)
      this.found.push(this.words);
    this.words = [];
    this.isRedirected = false;
  }
}
