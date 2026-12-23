/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { CommandHeredoc } from "../../models/command-heredoc.js";
import { Resources } from "../../resources.js";
import { CommandWords } from "./command-words.js";

export class CommandText {
  private readonly text: string;
  private readonly found: readonly (readonly string[])[];
  private heredocs: CommandHeredoc[] = [];
  private index: number = 0;
  private depth: number = 0;
  private count: number = 0;
  private isClear: boolean = true;

  public constructor(text: string) {
    this.text = text;
    this.found = this.readCommands(String.empty);
  }

  public get commands(): readonly (readonly string[])[] {
    return this.found;
  }

  public get reads(): number {
    return this.count;
  }

  private readCommands(end: string): readonly (readonly string[])[] {
    const words = new CommandWords();
    let opened = 0;
    while (this.isClear && this.index < this.text.length) {
      const mark = this.next();
      if (mark === end && opened === 0) {
        words.endCommand();
        return words.commands;
      }
      if (mark === Resources.groupEnd)
        opened = Math.max(0, opened - 1);
      else if (mark === Resources.groupStart && words.isAtStart) {
        opened++;
        continue;
      }
      this.readMark(mark, words);
    }
    this.isClear &&= end.length === 0;
    if (this.isClear)
      words.endCommand();
    return words.commands;
  }

  private readMark(mark: string, words: CommandWords): void {
    if (mark === Resources.backslash)
      this.readEscaped(words);
    else if (Resources.quoteMarks.includes(mark))
      this.readQuoted(mark, words);
    else if (mark === Resources.commentMark && words.word.length === 0)
      this.skipTo(this.lineEnd());
    else if (mark === Resources.substitutionMark)
      this.readBacktick(words);
    else if (mark === Resources.groupStart)
      this.readNested(Resources.groupEnd, words, words.word.length === 0 || words.word.endsWith(Resources.variableMark));
    else if (Resources.redirectMarks.includes(mark))
      this.readRedirect(mark, words);
    else if (Resources.commandEnds.includes(mark))
      this.endCommand(mark, words);
    else if (Resources.blankPattern.test(mark))
      words.endWord();
    else
      words.add(mark);
  }

  private endCommand(mark: string, words: CommandWords): void {
    if (mark === Resources.backgroundMark && this.peek() === Resources.outputMark)
      return;
    words.endCommand();
    if (mark === Resources.lineSeparator)
      this.skipHeredocs();
  }

  private readEscaped(words: CommandWords): void {
    const mark = this.next();
    if (mark === Resources.lineSeparator)
      words.endWord();
    else
      words.add(CommandText.unescape(mark));
  }

  private readBacktick(words: CommandWords): void {
    if (Resources.lineBreakPattern.test(this.peek())) {
      if (this.next() !== Resources.lineSeparator)
        this.next();
      words.endWord();
    }
    else
      this.readNested(Resources.substitutionMark, words, true);
  }

  private readNested(end: string, words: CommandWords, isRun: boolean): void {
    if (this.depth === Resources.commandDepthLimit) {
      this.isClear = false;
      return;
    }
    this.depth++;
    const commands = this.readCommands(end);
    this.depth--;
    if (this.isClear && isRun)
      words.include(commands);
    if (!words.word.endsWith(Resources.variableMark))
      words.add(Resources.variableMark);
  }

  private readQuoted(quote: string, words: CommandWords): void {
    if (words.word === Resources.hereStringMark && Resources.lineBreakPattern.test(this.peek())) {
      this.readHereString(quote);
      return;
    }
    const isPlain = quote !== Resources.quoteMarks[0];
    while (this.isClear && this.index < this.text.length) {
      const mark = this.next();
      if (mark === quote)
        return;
      if (isPlain)
        words.add(mark);
      else
        this.readQuotedMark(mark, words);
    }
    this.isClear = false;
  }

  private readQuotedMark(mark: string, words: CommandWords): void {
    if (mark === Resources.backslash)
      words.add(CommandText.unescape(this.next()));
    else if (mark === Resources.substitutionMark)
      this.readNested(mark, words, true);
    else if (mark === Resources.variableMark && this.peek() === Resources.groupStart) {
      this.next();
      this.readNested(Resources.groupEnd, words, true);
    }
    else
      words.add(mark);
  }

  private readHereString(quote: string): void {
    const end = Resources.lineSeparator + quote + Resources.hereStringMark;
    const found = this.text.indexOf(end, this.index);
    this.isClear = found >= 0;
    if (this.isClear)
      this.skipTo(found + end.length);
  }

  private readRedirect(mark: string, words: CommandWords): void {
    words.redirect();
    let marks = 1;
    while (this.peek() === mark) {
      this.next();
      marks++;
    }
    if (mark === Resources.inputMark && marks === 2)
      this.readHeredoc(words);
    else if (this.peek() === Resources.backgroundMark)
      this.next();
  }

  private readHeredoc(words: CommandWords): void {
    const isIndented = this.peek() === Resources.optionMark;
    if (isIndented)
      this.next();
    while (Resources.spacePattern.test(this.peek()))
      this.next();
    let end = String.empty;
    while (Resources.heredocWordPattern.test(this.peek())) {
      const mark = this.next();
      if (mark !== Resources.backslash && !Resources.quoteMarks.includes(mark))
        end += mark;
    }
    this.isClear = end.length > 0;
    this.heredocs.push(new CommandHeredoc(end, isIndented));
    words.add(Resources.variableMark);
    words.endWord();
  }

  private skipHeredocs(): void {
    const heredocs = this.heredocs;
    this.heredocs = [];
    for (const heredoc of heredocs) {
      let isEnded = false;
      while (!isEnded && this.index < this.text.length) {
        const start = this.index;
        this.skipTo(this.lineEnd());
        const line = this.text.slice(start, this.index).replace(Resources.trailingCarriageReturnPattern, String.empty);
        isEnded = (heredoc.isIndented ? line.replace(Resources.leadingTabsPattern, String.empty) : line) === heredoc.end;
        this.next();
      }
    }
  }

  private lineEnd(): number {
    const end = this.text.indexOf(Resources.lineSeparator, this.index);
    return end < 0 ? this.text.length : end;
  }

  private skipTo(index: number): void {
    this.count += index - this.index;
    this.index = index;
  }

  private peek(): string {
    return this.text.charAt(this.index);
  }

  private next(): string {
    this.count++;
    return this.text.charAt(this.index++);
  }

  private static unescape(mark: string): string {
    return Resources.escapableMarks.includes(mark) ? mark : Resources.backslash + mark;
  }
}
