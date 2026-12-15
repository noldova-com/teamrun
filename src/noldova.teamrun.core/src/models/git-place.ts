/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class GitPlace {
  public readonly folder: string;
  public readonly gitFolder: string;

  public constructor(folder: string, gitFolder: string) {
    this.folder = folder;
    this.gitFolder = gitFolder;
  }
}
