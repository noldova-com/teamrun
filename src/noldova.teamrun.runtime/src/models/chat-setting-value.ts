/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ChatSettingValue {
  public readonly label: string;
  public readonly argument: string;
  public readonly value: string;

  public constructor(label: string, argument: string, value: string) {
    this.label = label;
    this.argument = argument;
    this.value = value;
  }
}
