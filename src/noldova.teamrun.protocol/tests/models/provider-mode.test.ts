/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ProviderMode } from "@noldova/teamrun.protocol";

@TestClass
export class ProviderModeTests {
  private static readonly json: object = {
    id: "bypassPermissions", name: "Bypass permissions", description: "Runs every tool without asking.", unrestricted: true, readOnly: false,
    editsUnasked: false, asksBeforeEdits: false
  };

  @TestMethod
  public roundTripsThroughJson(): void {
    const value = ProviderMode.fromJson(ProviderModeTests.json);
    const plan = { id: "plan", name: "Plan", description: null, unrestricted: false, readOnly: false, editsUnasked: false, asksBeforeEdits: false };

    Assert.areEqual("bypassPermissions|Bypass permissions|Runs every tool without asking.|true|false|false|false",
      [value.id, value.name, value.description, value.unrestricted, value.readOnly, value.editsUnasked, value.asksBeforeEdits].join("|"));
    Assert.areEqual(JSON.stringify(ProviderModeTests.json), JSON.stringify(value.toJson()));
    Assert.areEqual(JSON.stringify(plan), JSON.stringify(new ProviderMode("plan", "Plan").toJson()));
    Assert.areEqual(true, ProviderMode.fromJson(new ProviderMode("plan", "Plan", null, false, true).toJson()).readOnly);
    Assert.areEqual(true, ProviderMode.fromJson(new ProviderMode("acceptEdits", "Accept edits", null, false, false, true).toJson()).editsUnasked);
    Assert.areEqual(true, ProviderMode.fromJson(new ProviderMode("default", "Manual", null, false, false, false, true).toJson()).asksBeforeEdits);
  }

  @TestMethod
  public readsAModeFromAnOlderRuntimeWithoutItsEditFlagsAsFlagless(): void {
    const value = ProviderMode.fromJson({ id: "default", name: "Manual", description: null, unrestricted: false, readOnly: false });

    Assert.areEqual("false|false", [value.editsUnasked, value.asksBeforeEdits].join("|"));
  }

  @TestMethod
  public takesAFilledIdAndNameAndADescriptionWhenGiven(): void {
    Assert.areEqual("id", Assert.throws(() => new ProviderMode(" ", "Plan"), ArgumentException).parameterName);
    Assert.areEqual("name", Assert.throws(() => new ProviderMode("plan", ""), ArgumentException).parameterName);
    Assert.areEqual("description", Assert.throws(() => new ProviderMode("plan", "Plan", " "), ArgumentException).parameterName);
  }

  @TestMethod
  public rejectsInvalidValuesWithTheirPath(): void {
    const cases: readonly [string, object][] = [
      ["$.id", { id: " ", name: "Plan", description: null, unrestricted: false, readOnly: false, editsUnasked: false, asksBeforeEdits: false }],
      ["$.name", { id: "plan", name: null, description: null, unrestricted: false, readOnly: false, editsUnasked: false, asksBeforeEdits: false }],
      ["$.unrestricted", { id: "plan", name: "Plan", description: null, readOnly: false, editsUnasked: false, asksBeforeEdits: false }],
      ["$.readOnly", { id: "plan", name: "Plan", description: null, unrestricted: false, editsUnasked: false, asksBeforeEdits: false }],
      ["$.editsUnasked", { id: "plan", name: "Plan", description: null, unrestricted: false, readOnly: false, editsUnasked: "no" }],
      ["$.asksBeforeEdits", { id: "plan", name: "Plan", description: null, unrestricted: false, readOnly: false, asksBeforeEdits: 1 }]
    ];

    for (const [path, json] of cases)
      Assert.areEqual(path, Assert.throws(() => ProviderMode.fromJson(json), JsonException).path);
  }
}
