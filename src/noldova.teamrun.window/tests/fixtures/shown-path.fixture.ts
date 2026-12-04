/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ShownPath {
  public readonly directory: string | null;
  public readonly text: string;

  public constructor(directory: string | null, text: string) {
    this.directory = directory;
    this.text = text;
  }
}
