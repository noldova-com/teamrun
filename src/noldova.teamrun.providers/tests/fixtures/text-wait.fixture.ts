/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class TextWait {
  public readonly text: string;
  public readonly resolve: () => void;

  public constructor(text: string, resolve: () => void) {
    this.text = text;
    this.resolve = resolve;
  }
}
