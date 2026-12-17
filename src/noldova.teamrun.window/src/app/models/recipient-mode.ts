/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class RecipientMode {
  public readonly name: string;
  public readonly unrestricted: boolean;

  public constructor(name: string, unrestricted: boolean) {
    this.name = name;
    this.unrestricted = unrestricted;
  }
}
