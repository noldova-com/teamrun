/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class LocatedAttachment {
  public readonly path: string;
  public readonly size: number;

  public constructor(path: string, size: number) {
    this.path = path;
    this.size = size;
  }
}
