/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class RowClass {
  public readonly name: string;
  public readonly isOn: boolean;

  public constructor(name: string, isOn: boolean) {
    this.name = name;
    this.isOn = isOn;
  }

  public static namesOf(classes: readonly RowClass[]): readonly string[] {
    return classes.filter(t => t.isOn).map(t => t.name);
  }
}
