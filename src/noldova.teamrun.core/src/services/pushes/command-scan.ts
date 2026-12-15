/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { CommandLauncher } from "../../models/command-launcher.js";
import { Resources } from "../../resources.js";
import { CommandText } from "./command-text.js";

export class CommandScan {
  private readonly entered: string[] = [];
  private readonly pushed: (readonly string[])[] = [];
  private count: number = 0;

  public constructor(command: string) {
    this.read(command);
  }

  public get folders(): readonly string[] {
    return this.entered;
  }

  public get pushes(): readonly (readonly string[])[] {
    return this.pushed;
  }

  public get reads(): number {
    return this.count;
  }

  private read(command: string): void {
    const text = new CommandText(command);
    this.count += text.reads;
    for (const words of text.commands)
      this.readCommand(words);
  }

  private readCommand(words: readonly string[]): void {
    const start = this.programAt(words);
    const word = words[start] ?? String.empty;
    const next = words[start + 1];
    if (Resources.folderCommands.includes(word) && !Object.isUndefined(next))
      this.entered.push(next);
    else if (CommandScan.programOf(word) === Resources.gitLauncher.name)
      this.readGit(words, start + 1);
  }

  private programAt(words: readonly string[]): number {
    let index = 0;
    while (index < words.length) {
      this.count++;
      const word = words[index] as string;
      const program = CommandScan.programOf(word);
      const launcher = Resources.commandLaunchers.find(t => t.name === program);
      if (!Object.isUndefined(launcher))
        index = this.afterOptions(words, index + 1, launcher);
      else if (Resources.shellPrograms.includes(program))
        index = this.readShell(words, index + 1, program);
      else if (program === Resources.evaluateCommand)
        index = this.readText(words, index + 1);
      else {
        const lead = CommandScan.leadOf(word, words[index + 1]);
        if (lead === 0)
          return index;
        index += lead;
      }
    }
    return index;
  }

  private readShell(words: readonly string[], start: number, program: string): number {
    let index = start;
    for (; Resources.shellOptionPattern.test(words[index] ?? String.empty); index++) {
      this.count++;
      const option = (words[index] as string).toLowerCase();
      if (Resources.nestedCommandPattern.test(option)) {
        if (Resources.wordShellPrograms.includes(program))
          return this.readText(words, index + 1);
        this.read(words[index + 1] ?? String.empty);
        return words.length;
      }
      if (Resources.shellValueOptionPattern.test(option))
        index++;
    }
    return words.length;
  }

  private readText(words: readonly string[], index: number): number {
    const text = words[index] ?? String.empty;
    if (!Resources.blankPattern.test(text))
      return index;
    this.read(text);
    return words.length;
  }

  private readGit(words: readonly string[], start: number): void {
    const end = this.afterOptions(words, start, Resources.gitLauncher);
    for (let index = start; index < end - 1; index++)
      if (words[index] === Resources.gitFolderOption)
        this.entered.push(words[++index] as string);
    const given = words.slice(end + 1);
    this.count += given.length;
    if (words[end] === Resources.gitPushCommand && !given.some(t => Resources.gitPushTrialOptions.includes(t)))
      this.pushed.push(given.filter(t => t !== Resources.blockEnd));
  }

  private afterOptions(words: readonly string[], start: number, launcher: CommandLauncher): number {
    let index = start;
    for (; words[index]?.startsWith(Resources.optionMark) === true; index++) {
      this.count++;
      const option = words[index] as string;
      const name = option.split(Resources.optionValueMark, 1).join();
      if (launcher.valueOptions.includes(name))
        index += option === name ? 1 : 0;
      else if (!launcher.flags.includes(option))
        return words.length;
    }
    return Math.min(words.length, index + launcher.operands);
  }

  private static leadOf(word: string, next: string | undefined): number {
    if (word === Resources.variableMark && next === Resources.blockStart || word.startsWith(Resources.variableMark) && next === Resources.optionValueMark)
      return 2;
    return Resources.commandLeads.includes(word) || Resources.assignmentPattern.test(word) ? 1 : 0;
  }

  private static programOf(word: string): string {
    return word.slice(Math.max(word.lastIndexOf(Resources.pathSeparator), word.lastIndexOf(Resources.backslash)) + 1).toLowerCase()
      .replace(Resources.programSuffixPattern, String.empty);
  }
}
