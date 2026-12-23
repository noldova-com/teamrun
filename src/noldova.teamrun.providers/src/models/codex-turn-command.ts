/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class CodexTurnCommand {
  public readonly text: string;
  private readonly isListable: boolean;
  private hasLeft: boolean = false;
  private isListed: boolean = false;

  public constructor(text: string, isListable: boolean) {
    this.text = text;
    this.isListable = isListable;
  }

  public get isWaitedOn(): boolean {
    return !this.hasLeft;
  }

  public get isKept(): boolean {
    return !this.isListable || this.hasLeft || this.isListed;
  }

  public noteListed(): void {
    this.isListed = true;
  }

  public leave(): void {
    this.hasLeft = true;
  }
}
