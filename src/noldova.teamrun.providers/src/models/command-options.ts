/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ShellToken } from "./shell-token.js";

export class CommandOptions {
  public readonly operands: readonly ShellToken[];
  public readonly options: ReadonlyMap<string, ShellToken | null>;

  public constructor(operands: readonly ShellToken[], options: ReadonlyMap<string, ShellToken | null>) {
    this.operands = operands;
    this.options = options;
  }
}
