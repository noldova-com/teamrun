/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class GapCase {
  public readonly width: string;
  public readonly size: number;
  public readonly isLastTextOnly: boolean;
  public readonly follower: string;

  public constructor(width: string, size: number, isLastTextOnly: boolean = false, follower: string = String.empty) {
    this.width = width;
    this.size = size;
    this.isLastTextOnly = isLastTextOnly;
    this.follower = follower;
  }

  public static get sizes(): readonly GapCase[] {
    return [new GapCase("900px", 13), new GapCase("360px", 13), new GapCase("900px", 18)];
  }

  public static get all(): readonly GapCase[] {
    return GapCase.sizes.flatMap(t => [true, false].map(isLastTextOnly => new GapCase(t.width, t.size, isLastTextOnly)));
  }

  public before(follower: string): GapCase {
    return new GapCase(this.width, this.size, this.isLastTextOnly, follower);
  }
}
