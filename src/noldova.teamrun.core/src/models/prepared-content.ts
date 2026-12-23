/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class PreparedContent {
  public readonly hash: string;
  public readonly length: number;
  public readonly data: string;

  public constructor(hash: string, length: number, data: string) {
    this.hash = hash;
    this.length = length;
    this.data = data;
  }
}
