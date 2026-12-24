/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class FilledResultCase {
  public readonly place: string;
  public readonly after: number;
  public readonly asked: number;

  public constructor(place: string, after: number, asked: number = 0) {
    this.place = place;
    this.after = after;
    this.asked = asked;
  }

  public static get places(): readonly FilledResultCase[] {
    return [new FilledResultCase("in the middle of the chat", 12), new FilledResultCase("at the chat's end", 0)];
  }
}
