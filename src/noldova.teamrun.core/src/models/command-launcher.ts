/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class CommandLauncher {
  public readonly name: string;
  public readonly flags: readonly string[];
  public readonly valueOptions: readonly string[];
  public readonly operands: number;

  public constructor(name: string, flags: readonly string[] = [], valueOptions: readonly string[] = [], operands: number = 0) {
    this.name = name;
    this.flags = [...flags];
    this.valueOptions = [...valueOptions];
    this.operands = operands;
  }
}
