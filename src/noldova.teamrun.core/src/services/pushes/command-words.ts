/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Resources } from "../../resources.js";

export class CommandWords {
  private readonly found: (readonly string[])[] = [];
  private words: string[] = [];
  private text: string = String.empty;
  private isRedirected: boolean = false;

  public get commands(): readonly (readonly string[])[] {
    return this.found;
  }

  public get word(): string {
    return this.text;
  }

  public get isAtStart(): boolean {
    return this.words.length === 0 && this.text.length === 0 && !this.isRedirected;
  }

  public add(text: string): void {
    this.text += text;
  }

  public include(commands: readonly (readonly string[])[]): void {
    for (const command of commands)
      this.found.push(command);
  }

  public redirect(): void {
    if (Resources.descriptorPattern.test(this.text))
      this.text = String.empty;
    this.endWord();
    this.isRedirected = true;
  }

  public endWord(): void {
    if (this.text.length === 0)
      return;
    if (!this.isRedirected)
      this.words.push(this.text);
    this.text = String.empty;
    this.isRedirected = false;
  }

  public endCommand(): void {
    this.endWord();
    if (this.words.length > 0)
      this.found.push(this.words);
    this.words = [];
    this.isRedirected = false;
  }
}
