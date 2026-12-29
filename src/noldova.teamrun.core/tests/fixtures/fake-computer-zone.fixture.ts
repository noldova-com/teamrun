/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IComputerZone } from "@noldova/teamrun.core";

export class FakeComputerZone implements IComputerZone {
  public zone: string = "UTC";

  public reads: number = 0;

  public readAsync(): Promise<string> {
    this.reads++;
    return Promise.resolve(this.zone);
  }
}
