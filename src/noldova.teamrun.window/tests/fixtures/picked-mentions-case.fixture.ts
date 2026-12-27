/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class PickedMentionsCase {
  public readonly kind: string;
  public readonly value: string;
  public readonly named: string;

  public constructor(kind: string, value: string, named: string) {
    this.kind = kind;
    this.value = value;
    this.named = named;
  }
}
