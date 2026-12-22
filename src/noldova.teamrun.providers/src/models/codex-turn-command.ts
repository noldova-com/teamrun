/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class CodexTurnCommand {
  public readonly text: string;
  public readonly left: PromiseWithResolvers<boolean> = Promise.withResolvers<boolean>();
  private hasLeft: boolean = false;

  public constructor(text: string) {
    this.text = text;
  }

  public get isWaitedOn(): boolean {
    return !this.hasLeft;
  }

  public leave(runsOn: boolean): void {
    this.hasLeft = true;
    this.left.resolve(runsOn);
  }
}
