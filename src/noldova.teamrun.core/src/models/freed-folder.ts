/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
export class FreedFolder {
  public readonly folder: string;
  public readonly at: string;

  public constructor(folder: string, at: string) {
    this.folder = folder;
    this.at = at;
  }
}
