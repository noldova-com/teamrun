/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ShellToken } from "./shell-token.js";

export class CmdletCall {
  public readonly named: ReadonlyMap<string, ShellToken>;
  public readonly switches: readonly string[];
  public readonly positional: readonly ShellToken[];

  public constructor(named: ReadonlyMap<string, ShellToken>, switches: readonly string[], positional: readonly ShellToken[]) {
    this.named = named;
    this.switches = switches;
    this.positional = positional;
  }
}
