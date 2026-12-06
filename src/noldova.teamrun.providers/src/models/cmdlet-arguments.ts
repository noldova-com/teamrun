/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class CmdletArguments {
  public readonly named: ReadonlyMap<string, string>;
  public readonly switches: readonly string[];
  public readonly positional: readonly string[];

  public constructor(named: ReadonlyMap<string, string>, switches: readonly string[], positional: readonly string[]) {
    this.named = named;
    this.switches = switches;
    this.positional = positional;
  }
}
