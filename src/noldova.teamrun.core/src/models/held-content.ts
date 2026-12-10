/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class HeldContent {
  public readonly key: string;
  public readonly text: string;

  public constructor(key: string, text: string) {
    this.key = key;
    this.text = text;
  }
}
