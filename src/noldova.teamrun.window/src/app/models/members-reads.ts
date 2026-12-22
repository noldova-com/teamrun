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
  public readonly succeeded: number;
  public readonly failed: number;

  public constructor(running: number, succeeded: number, failed: number) {
    this.running = running;
    this.succeeded = succeeded;
    this.failed = failed;
  }

  public start(): MembersReads {
    return new MembersReads(this.running + 1, this.succeeded, this.failed);
  }

  public succeed(): MembersReads {
    return new MembersReads(this.running - 1, this.succeeded + 1, this.failed);
  }

  public fail(): MembersReads {
    return new MembersReads(this.running - 1, this.succeeded, this.failed + 1);
  }

  public overtake(): MembersReads {
    return new MembersReads(this.running - 1, this.succeeded, this.failed);
  }

  public hasSucceededSince(earlier: MembersReads): boolean {
    return this.succeeded > earlier.succeeded;
  }

  public hasFailedSince(earlier: MembersReads): boolean {
    return this.failed > earlier.failed;
  }

  public isOverSince(earlier: MembersReads): boolean {
    return this.running === 0 || this.hasFailedSince(earlier);
  }
}
