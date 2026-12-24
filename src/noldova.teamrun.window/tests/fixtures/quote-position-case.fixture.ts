/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class QuotePositionCase {
  public readonly place: string;
  public readonly text: string;
  public readonly position: number;
  public readonly quote: string;

  public constructor(place: string, text: string, position: number, quote: string) {
    this.place = place;
    this.text = text;
    this.position = position;
    this.quote = quote;
  }
}
