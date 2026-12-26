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
  public readsOnlyDaysAndTimesThatExist(): void {
    const real = ["2024.02.29-abcdef0", "2000.2.29-abcdef0", "2026.12.31-23-59-59-abcdef0", "2026.01.01-00-00-00-abcdef0", "0096.02.29-abcdef0"];
    const unreal = ["2026.02.31-abcdef0", "2025.02.29-abcdef0", "1900.02.29-abcdef0", "2026.00.10-abcdef0", "2026.13.10-abcdef0", "2026.10.00-abcdef0",
      "2026.10.32-abcdef0", "2026.04.31-abcdef0", "2026.10.22-24-00-00-abcdef0", "2026.10.22-23-60-00-abcdef0", "2026.10.22-23-59-60-abcdef0"];

    Assert.areEqual(real.join(), real.map(t => DatedVersion.tryParse(t)?.text).join());
    Assert.areEqual(String.empty, unreal.filter(t => !Object.isNull(DatedVersion.tryParse(t))).join());
  }

  @TestMethod
  public readsAYearBelow100AsItIsWritten(): void {
    const early = DatedVersion.tryParse("0050.02.03-abcdef0");
    const late = DatedVersion.tryParse("1950.02.03-abcdef0");

    Assert.isNotNull(early);
    Assert.isNotNull(late);
    Assert.areEqual(-1, early.compareTo(late));
  }

  @TestMethod
  public readsNoVersionThatNamesNoDayOrNoCommit(): void {
    for (const text of ["2.1.211", "2026.10.22", "2026.10.22-beta", "2026.10.22-18-40-0a0a0a0-", "v2026.10.22-27dcf5f", String.empty])
      Assert.isNull(DatedVersion.tryParse(text), text);
  }
}
