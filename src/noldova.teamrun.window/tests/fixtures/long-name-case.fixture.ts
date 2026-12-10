/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class LongNameCase {
  public readonly where: string;
  public readonly zoomed: boolean;

  public constructor(where: string, zoomed: boolean) {
    this.where = where;
    this.zoomed = zoomed;
  }
}
