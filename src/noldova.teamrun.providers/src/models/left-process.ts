/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class LeftProcess {
  public readonly processId: number;
  public readonly launched: number;
  public readonly exited: number;

  public constructor(processId: number, launched: number, exited: number) {
    this.processId = processId;
    this.launched = launched;
    this.exited = exited;
  }
}
