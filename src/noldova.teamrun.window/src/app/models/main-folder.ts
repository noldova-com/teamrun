/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class MainFolder {
  public readonly path: string;
  public readonly name: string;
  public readonly isMissing: boolean;

  public constructor(path: string, name: string, isMissing: boolean) {
    this.path = path;
    this.name = name;
    this.isMissing = isMissing;
  }
}
