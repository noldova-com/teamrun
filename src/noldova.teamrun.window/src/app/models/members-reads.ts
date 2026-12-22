/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class MembersReads {
  public static readonly none: MembersReads = new MembersReads(0, 0, 0);

  public readonly running: number;
  public readonly ended: number;
  public readonly succeeded: number;

  public constructor(running: number, ended: number, succeeded: number) {
    this.running = running;
    this.ended = ended;
    this.succeeded = succeeded;
  }

  public start(): MembersReads {
    return new MembersReads(this.running + 1, this.ended, this.succeeded);
  }

  public end(isSuccess: boolean): MembersReads {
    return new MembersReads(this.running - 1, this.ended + 1, this.succeeded + (isSuccess ? 1 : 0));
  }

  public hasSucceededSince(earlier: MembersReads): boolean {
    return this.succeeded > earlier.succeeded;
  }

  public isOverSince(earlier: MembersReads): boolean {
    return this.running === 0 || this.ended > earlier.ended;
  }
}
