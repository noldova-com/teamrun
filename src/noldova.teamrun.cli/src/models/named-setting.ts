/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class NamedSetting {
  public readonly field: string;
  public readonly label: string;
  public readonly value: string | null;

  public constructor(field: string, label: string, value: string | null) {
    this.field = field;
    this.label = label;
    this.value = value;
  }
}
