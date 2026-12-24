/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class LeftWork {
  public readonly ended: Promise<boolean>;
  private readonly stop: () => Promise<readonly number[]>;
  private readonly listen: (write: (text: string) => void) => void;

  public constructor(ended: Promise<boolean>, stop: () => Promise<readonly number[]>, listen: (write: (text: string) => void) => void) {
    this.ended = ended;
    this.stop = stop;
    this.listen = listen;
  }

  public stopAsync(): Promise<readonly number[]> {
    return this.stop();
  }

  public onOutput(write: (text: string) => void): void {
    this.listen(write);
  }
}
