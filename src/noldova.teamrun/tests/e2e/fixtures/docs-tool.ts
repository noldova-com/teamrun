/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class DocsTool {
  public readonly name: string;
  public readonly arguments: Readonly<Record<string, unknown>>;
  public readonly keep: string | null;

  public constructor(name: string, args: Readonly<Record<string, unknown>>, keep: string | null = null) {
    this.name = name;
    this.arguments = args;
    this.keep = keep;
  }

  public toJSON(): object {
    return Object.isNull(this.keep) ? { name: this.name, arguments: this.arguments } : { name: this.name, arguments: this.arguments, keep: this.keep };
  }
}
