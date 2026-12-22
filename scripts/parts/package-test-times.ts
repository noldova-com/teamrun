/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readFile } from "node:fs/promises";

import { JsonFields } from "../totals/json-fields.ts";

export class PackageTestTimes {
  public static readonly FILE_SEGMENTS: readonly string[] = ["src", "package-test-times.json"];
  public static readonly OTHER_CHECKS_SECONDS: number = 90;

  private static readonly UNTIMED_SECONDS_PER_TEST: number = 0.025;

  private readonly times: JsonFields;

  public constructor(times: JsonFields) {
    this.times = times;
  }

  public static async readAsync(file: string): Promise<PackageTestTimes> {
    return new PackageTestTimes(JsonFields.parse(await readFile(file, "utf8"), file));
  }

  public secondsOf(file: string, tests: number): number {
    return this.times.has(file) ? this.times.number(file) : tests * PackageTestTimes.UNTIMED_SECONDS_PER_TEST;
  }
}
