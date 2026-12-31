/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

export class ModeInForce {
  private readonly choices: Set<Promise<void>> = new Set();
  private allows: boolean = false;
  private taking: Promise<void> = Promise.resolve();

  public get allowsAsks(): boolean {
    return this.allows && this.choices.size === 0;
  }

  public beginChoice(): () => void {
    const choice = Promise.withResolvers<void>();
    this.choices.add(choice.promise);
    return () => {
      this.choices.delete(choice.promise);
      choice.resolve();
    };
  }

  public async settledAsync(): Promise<void> {
    while (this.choices.size > 0)
      await Promise.all(this.choices);
  }

  public lower(): void {
    this.allows = false;
  }

  public raise(allowsAsks: boolean): void {
    this.allows = allowsAsks;
  }

  public async takeInTurnAsync(takeAsync: () => Promise<void>): Promise<void> {
    const taking = this.taking.then(takeAsync);
    this.taking = taking.catch(() => undefined);
    await taking;
  }
}
