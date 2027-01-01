/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class AutomationHold {
  public readonly isHeld: boolean;
  public readonly isUnsaved: boolean;
  public readonly isLostOnClose: boolean;
  public readonly isUnknown: boolean;

  public constructor(isHeld: boolean, isUnsaved: boolean, isLostOnClose: boolean, isUnknown: boolean) {
    this.isHeld = isHeld;
    this.isUnsaved = isUnsaved;
    this.isLostOnClose = isLostOnClose;
    this.isUnknown = isUnknown;
  }

  public get blocksStarts(): boolean {
    return this.isHeld || this.isUnknown;
  }

  public get key(): string {
    return [this.isHeld, this.isUnsaved, this.isLostOnClose, this.isUnknown].join();
  }
}
