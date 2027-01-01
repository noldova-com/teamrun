/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class InheritedMode {
  public readonly file: string;
  public readonly mode: string | null;

  public constructor(file: string, mode: string | null) {
    this.file = file;
    this.mode = mode;
  }
}
