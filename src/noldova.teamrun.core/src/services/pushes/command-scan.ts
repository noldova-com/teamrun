/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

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
    const first = words.findIndex(t => !Resources.commandLeads.includes(t));
    const folder = words[first + 1];
    if (Resources.folderCommands.includes(words[first] ?? String.empty) && !Object.isUndefined(folder))
      this.entered.push(folder);
    let option = String.empty;
    for (let index = 0; index < words.length; index++) {
      this.count++;
      const word = words[index] as string;
      if (Resources.gitProgramPattern.test(word))
        index = this.readGit(words, index + 1);
      else if (Resources.nestedCommandPattern.test(option) && Resources.blankPattern.test(word))
        this.read(word);
      option = word;
    }
  }

  private readGit(words: readonly string[], start: number): number {
    let index = start;
    while (words[index]?.startsWith(Resources.optionMark) === true) {
      this.count++;
      const option = words[index] as string;
      const value = words[index + 1];
      if (option === Resources.gitFolderOption && !Object.isUndefined(value))
        this.entered.push(value);
      index += Resources.gitValueOptions.includes(option) ? 2 : 1;
    }
    if (words[index] !== Resources.gitPushCommand)
      return index - 1;
    this.pushed.push(words.slice(index + 1));
    return words.length;
  }
}
