/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { WorkCheckChanges } from "@noldova/teamrun.protocol";

@TestClass
export class WorkCheckChangesTests {
  @TestMethod
  public roundTripsThroughJsonAndRefusesABlankId(): void {
    const json = { messageId: "m1", at: "2026-12-29T10:00:00.000Z", files: ["src/cart.ts"], filesKey: "k1", uncompared: ["shared"] };

    Assert.areEqual(JSON.stringify(json), JSON.stringify(WorkCheckChanges.fromJson(json).toJson()));
    Assert.areEqual("true false false", [new WorkCheckChanges("m1", "", [], "k1"), new WorkCheckChanges("m1", "", ["a.ts"], "k1"),
      new WorkCheckChanges("m1", "", [], "k1", ["shared"])].map(t => t.isEmpty).join(" "));
    Assert.areEqual("messageId", Assert.throws(() => new WorkCheckChanges(" ", "", [], ""), ArgumentException).parameterName);
    Assert.throws(() => WorkCheckChanges.fromJson({ ...json, files: null }), JsonException);
  }
}
