/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class RecordedStatement {
  public readonly path: string;
  public readonly text: string;

  public constructor(path: string, text: string) {
    this.path = path;
    this.text = text;
  }
}
