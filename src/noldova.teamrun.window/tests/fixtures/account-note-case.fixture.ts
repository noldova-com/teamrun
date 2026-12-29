/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class AccountNoteCase {
  public readonly label: string;
  public readonly selector: string;
  public readonly said: string;
  public readonly again: string;

  public constructor(label: string, selector: string, said: string, again: string) {
    this.label = label;
    this.selector = selector;
    this.said = said;
    this.again = again;
  }
}
