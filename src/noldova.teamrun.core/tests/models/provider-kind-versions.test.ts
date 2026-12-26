/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ProviderKindVersions } from "@noldova/teamrun.core";

@TestClass
export class ProviderKindVersionsTests {
  @TestMethod
  public offersTheLatestVersionOnlyWhenItIsNewerThanTheInstalledOneOrTheInstalledOneIsUnknown(): void {
    const cases: readonly [string | null, string | null, string | null][] = [
      ["2.1.211", "2.1.212", "2.1.212"],
      ["1.9.9", "1.10.0", "1.10.0"],
      ["2.1", "2.1.1", "2.1.1"],
      ["1.0.70", "1.0.62", null],
      ["2.1.211", "2.1.211", null],
      ["2.1.0", "2.1", null],
      ["2.1.211-beta.1", "2.1.211", "2.1.211"],
      ["0.175.0-alpha.3", "0.175.0", "0.175.0"],
      ["0.175.0", "0.175.0-alpha.3", null],
      ["0.175.0", "0.176.0-alpha.1", "0.176.0-alpha.1"],
      ["0.175.0-alpha.3", "0.175.0-alpha.10", "0.175.0-alpha.10"],
      ["0.175.0-alpha.10", "0.175.0-alpha.3", null],
      ["0.175.0-alpha", "0.175.0-alpha.1", "0.175.0-alpha.1"],
      ["0.175.0-alpha.1", "0.175.0-alpha", null],
      ["0.175.0-alpha.1", "0.175.0-beta", "0.175.0-beta"],
      ["0.175.0-1", "0.175.0-alpha", "0.175.0-alpha"],
      ["0.175.0-beta", "0.175.0-alpha", null],
      ["0.175.0-beta", "0.175.0-2", null],
      ["0.175.0-rc.1", "0.175.0-rc.1", null],
      ["0.175.0+build.1", "0.175.0+build.2", null],
      ["2026.10.22-27dcf5f", "2027.01.15-7ae6800", "2027.01.15-7ae6800"],
      ["2027.01.15-7ae6800", "2026.10.22-27dcf5f", null],
      ["2026.10.22-0123456", "2026.10.22-27dcf5f", "2026.10.22-27dcf5f"],
      ["2026.10.22-0123456", "2026.10.22-0123456", null],
      ["2026.10.21-0123456", "2026.10.22-0123456", "2026.10.22-0123456"],
      ["2026.10.22-27dcf5f", "no version", null],
      ["no version", "2.1.212", null],
      ["2.1.211", null, null],
      [null, "2.1.212", "2.1.212"]
    ];

    for (const [installed, latest, update] of cases)
      Assert.areEqual(update, new ProviderKindVersions(installed, latest).update, `${installed} ${latest}`);
    Assert.areEqual(null, new ProviderKindVersions("2.1.211", "2.1.212", null, true).update);
    Assert.areEqual("null null null", [ProviderKindVersions.unknown.installed, ProviderKindVersions.unknown.latest, ProviderKindVersions.unknown.update].map(String).join(" "));
  }
}
