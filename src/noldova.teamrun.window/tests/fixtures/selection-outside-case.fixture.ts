/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class SelectionOutsideCase {
  public readonly place: string;
  public readonly start: string;
  public readonly end: string;

  public constructor(place: string, start: string, end: string) {
    this.place = place;
    this.start = start;
    this.end = end;
  }
}
