/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class SharedImageCopy {
  public readonly name: string;
  public readonly size: number;
  public readonly writtenAt: number;

  public constructor(name: string, size: number, writtenAt: number) {
    this.name = name;
    this.size = size;
    this.writtenAt = writtenAt;
  }
}
