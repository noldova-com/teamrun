/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class PendingCommand {
  public readonly name: string;
  public readonly start: number;

  public constructor(name: string, start: number) {
    this.name = name;
    this.start = start;
  }
}
