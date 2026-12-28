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
import { ProviderRemovalEffect, ProviderUse, TeammateFallback } from "@noldova/teamrun.protocol";

@TestClass
export class ProviderRemovalEffectTests {
  @TestMethod
  public keepsWhereATeammateGoesThroughJsonAndRefusesMalformedValues(): void {
    const moved = new ProviderRemovalEffect("t1", ProviderUse.Own, new TeammateFallback("a2", "model-b", "low"));
    const stopped = new ProviderRemovalEffect("t2", ProviderUse.WorksOn, null);

    for (const value of [moved, stopped])
      Assert.areEqual(JSON.stringify(value.toJson()), JSON.stringify(ProviderRemovalEffect.fromJson(value.toJson()).toJson()));
    Assert.areEqual("a2|model-b|low", Object.values(ProviderRemovalEffect.fromJson(moved.toJson()).goesOnWith?.toJson() ?? {}).join("|"));
    Assert.areEqual("$.use", Assert.throws(() => ProviderRemovalEffect.fromJson({ ...moved.toJson(), use: "Borrowed" }), JsonException).path);
    Assert.throws(() => new ProviderRemovalEffect(" ", ProviderUse.Own, null), ArgumentException);
  }
}
