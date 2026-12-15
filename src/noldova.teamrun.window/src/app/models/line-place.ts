/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class LinePlace {
  private readonly id: string;
  private readonly isCarried: boolean;
  private readonly isActive: boolean;

  public readonly isWorking: boolean;

  public constructor(id: string, isCarried: boolean, isActive: boolean, isWorking: boolean) {
    this.id = id;
    this.isCarried = isCarried;
    this.isActive = isActive;
    this.isWorking = isWorking;
  }

  public continues(previous: LinePlace): boolean {
    return this.id === previous.id && this.isCarried && !previous.isActive;
  }
}
