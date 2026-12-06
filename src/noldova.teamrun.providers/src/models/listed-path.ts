/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ListedPath {
  public readonly path: string | null;
  public readonly isRecursive: boolean;

  public constructor(path: string | null, isRecursive: boolean) {
    this.path = path;
    this.isRecursive = isRecursive;
  }
}
