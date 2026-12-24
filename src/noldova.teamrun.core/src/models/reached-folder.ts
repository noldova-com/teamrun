/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ReachedFolder {
  public readonly path: string;
  public readonly isNear: boolean;

  public constructor(path: string, isNear: boolean) {
    this.path = path;
    this.isNear = isNear;
  }
}
