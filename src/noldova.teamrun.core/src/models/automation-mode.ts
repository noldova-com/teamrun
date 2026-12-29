/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class AutomationMode {
  public readonly level: number;
  public readonly id: string | null;
  public readonly name: string | null;

  public constructor(level: number, id: string | null, name: string | null) {
    this.level = level;
    this.id = id;
    this.name = name;
  }
}
