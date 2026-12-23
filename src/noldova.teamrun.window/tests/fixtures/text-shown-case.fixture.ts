/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class TextShownCase {
  public readonly name: string;
  public readonly isLastTextOnly: boolean;

  public constructor(name: string, isLastTextOnly: boolean) {
    this.name = name;
    this.isLastTextOnly = isLastTextOnly;
  }
}
