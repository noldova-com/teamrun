/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

export class OpeningOptions {
  public static readonly DEFAULT_STARTS: number = 10;
  private static readonly STARTS_OPTION: string = "--starts";
  private static readonly RELEASE_OPTION: string = "--release";
  private static readonly COUNT: RegExp = /^[1-9]\d?$/;
  private static readonly VERSION: RegExp = /^\d+\.\d+\.\d+$/;

  public readonly starts: number;
  public readonly release: string | null;

  public constructor(starts: number, release: string | null) {
    this.starts = starts;
    this.release = release;
  }

  public static parse(args: readonly string[]): OpeningOptions | null {
    let starts = OpeningOptions.DEFAULT_STARTS;
    let release: string | null = null;
    for (let index = 0; index < args.length; index += 2) {
      const value = args[index + 1];
      if (args[index] === OpeningOptions.STARTS_OPTION && !Object.isUndefined(value) && OpeningOptions.COUNT.test(value))
        starts = Number(value);
      else if (args[index] === OpeningOptions.RELEASE_OPTION && !Object.isUndefined(value) && OpeningOptions.VERSION.test(value))
        release = value;
      else
        return null;
    }
    return new OpeningOptions(starts, release);
  }
}
