/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class FoundDocsShot {
  public readonly name: string;
  public readonly line: number;

  public constructor(name: string, line: number) {
    this.name = name;
    this.line = line;
  }
}
