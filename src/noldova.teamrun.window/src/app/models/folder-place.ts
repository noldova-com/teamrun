/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class FolderPlace {
  public static isWithin(folder: string, root: string): boolean {
    return folder === root || folder.startsWith(`${root}/`) || folder.startsWith(`${root}\\`);
  }
}
