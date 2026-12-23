/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { createHash } from "node:crypto";
import { inspect } from "node:util";

import "@noldova/context.core";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { SharedMcpValues } from "@noldova/teamrun.core";

@TestClass
export class SharedMcpValuesTests {
  @TestMethod
  public tellsAServersSavedValuesApartWithoutTheirOrder(): void {
    const first = SharedMcpValuesTests.values({ KEY: "one", REGION: "eu" });

    Assert.areEqual(first.fingerprintOf("search"), SharedMcpValuesTests.values({ REGION: "eu", KEY: "one" }).fingerprintOf("search"));
  }

  @TestMethod
  @TestData("replaced", "KEY,two;REGION,eu")
  @TestData("removed", "KEY,one")
  @TestData("added", "KEY,one;REGION,eu;TEAM,blue")
  @TestData("swapped", "KEY,eu;REGION,one")
  public changesItsFingerprintWithEachSavedValue(_change: string, named: string): void {
    const now = SharedMcpValuesTests.values(Object.fromEntries(named.split(";").map(t => t.split(","))));

    Assert.areNotEqual(SharedMcpValuesTests.values({ KEY: "one", REGION: "eu" }).fingerprintOf("search"), now.fingerprintOf("search"));
  }

  @TestMethod
  public hasNoFingerprintForAServerWithoutASavedValue(): void {
    Assert.areEqual(JSON.stringify([null, null, null]), JSON.stringify([SharedMcpValuesTests.values({}).fingerprintOf("search"),
      SharedMcpValuesTests.values({ KEY: "one" }).fingerprintOf("docs"), SharedMcpValues.none.fingerprintOf("search")]));
  }

  @TestMethod
  public showsNeitherAValueNorItsPlainHashNorItsLength(): void {
    const value = "dummy-value-4c1b";
    const short = SharedMcpValuesTests.values({ KEY: value });
    const long = SharedMcpValuesTests.values({ KEY: value.repeat(50) });
    const shown = String(short.fingerprintOf("search"));
    const hashes = [value, JSON.stringify(["search", ["KEY", value]])].map(t => createHash("sha256").update(t).digest("hex"));

    Assert.areEqual(shown.length, long.fingerprintOf("search")?.length);
    Assert.isFalse(hashes.includes(shown));
    Assert.isFalse([shown, JSON.stringify(short), inspect(short, { depth: null, showHidden: true })].some(t => t.includes(value)));
  }

  private static values(named: Readonly<Record<string, string>>): SharedMcpValues {
    return new SharedMcpValues(new Map([["search", new Map(Object.entries(named))]]));
  }
}
