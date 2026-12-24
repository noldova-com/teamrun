/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class SlowTest {
  private static readonly USUAL_LIMIT: number = 15_000;
  private static readonly USUAL_SLOW: number = 7_000;

  public readonly file: string;
  public readonly name: string;
  public readonly duration: number;
  public readonly limit: number;

  public constructor(file: string, name: string, duration: number, limit: number) {
    this.file = file;
    this.name = name;
    this.duration = duration;
    this.limit = limit;
  }

  public get isClose(): boolean {
    return this.duration * SlowTest.USUAL_LIMIT >= this.limit * SlowTest.USUAL_SLOW;
  }
}
