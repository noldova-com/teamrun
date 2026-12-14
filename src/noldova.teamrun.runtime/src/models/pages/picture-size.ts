/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class PictureSize {
  public readonly name: string;
  public readonly bytes: number;

  public constructor(name: string, bytes: number) {
    this.name = name;
    this.bytes = bytes;
  }
}
