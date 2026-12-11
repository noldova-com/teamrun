/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class SizedSpec {
  public readonly name: string;
  public readonly size: number;

  public constructor(name: string, size: number) {
    this.name = name;
    this.size = size;
  }
}
