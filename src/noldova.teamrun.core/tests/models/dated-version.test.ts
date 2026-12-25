/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { DatedVersion } from "@noldova/teamrun.core";

@TestClass
export class DatedVersionTests {
  @TestMethod
  public ordersVersionsByTheirDayAndTimeAndThenByTheirCommit(): void {
    const ordered = ["2025.12.31-ffffff0", "2026.9.30-ffffff0", "2026.10.04-0a1b2c3", "2026.10.22-0123456", "2026.10.22-27dcf5f", "2026.10.22-09-15-00-0c0c0c0",
      "2026.10.22-18-40-00-0a0a0a0", "2026.10.22-18-40-01-0a0a0a0", "2027.01.15-7ae6800"];
    const versions = ordered.map(t => DatedVersion.tryParse(t)).filter(t => !Object.isNull(t));
    const signs: string[] = [];

    for (const [index, version] of versions.entries())
      for (const other of versions.slice(index + 1))
        signs.push(`${version.compareTo(other)}${other.compareTo(version)}`);

    Assert.areEqual(ordered.join(), versions.map(t => t.text).join());
    Assert.areEqual(36, signs.length);
    Assert.isTrue(signs.every(t => t === "-11"));
    Assert.isTrue(versions.every(t => t.compareTo(t) === 0));
  }

  @TestMethod
  public readsNoVersionThatNamesNoDayOrNoCommit(): void {
    for (const text of ["2.1.211", "2026.10.22", "2026.10.22-beta", "2026.10.22-18-40-0a0a0a0-", "v2026.10.22-27dcf5f", String.empty])
      Assert.isNull(DatedVersion.tryParse(text), text);
  }
}
