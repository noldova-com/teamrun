/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ContentPathSegment {
  public readonly value: string | number;
  public readonly end: number;

  public constructor(value: string | number, end: number) {
    this.value = value;
    this.end = end;
  }
}
