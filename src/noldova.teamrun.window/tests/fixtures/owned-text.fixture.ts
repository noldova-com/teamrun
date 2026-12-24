/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class OwnedText {
  public readonly text: string;
  public readonly owner: string;

  public constructor(text: string, owner: string) {
    this.text = text;
    this.owner = owner;
  }
}
