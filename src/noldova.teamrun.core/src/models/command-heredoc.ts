/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class CommandHeredoc {
  public readonly end: string;
  public readonly isIndented: boolean;

  public constructor(end: string, isIndented: boolean) {
    this.end = end;
    this.isIndented = isIndented;
  }
}
