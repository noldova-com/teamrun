/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class Understood {
  public readonly certain: string;
  public readonly possible: string;

  public constructor(certain: string, possible: string) {
    this.certain = certain;
    this.possible = possible;
  }
}
