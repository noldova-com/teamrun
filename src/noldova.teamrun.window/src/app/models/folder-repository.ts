/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class FolderRepository {
  public readonly folder: string;
  public readonly top: string;

  public constructor(folder: string, top: string) {
    this.folder = folder;
    this.top = top;
  }
}
