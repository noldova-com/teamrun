/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ModelNames, ProviderModel, ProviderSpeed } from "@noldova/teamrun.protocol";

@TestClass
export class ModelNamesTests {
  private static readonly names: ModelNames = new ModelNames([
    new ProviderModel("default", "Opus 5.6", "", ["medium", "high"], true, "opus-5-6", null, "medium", { high: "Deep" }, [new ProviderSpeed("fast", "Quick")]),
    new ProviderModel("auto", "Auto", "", ["low", "max"], false, null, null, null, {}, [], null, null, null, "max")
  ]);

  @TestMethod
  public namesAModelByItsIdItsResolvedIdOrOneOfItsEfforts(): void {
    const names = ModelNamesTests.names;

    Assert.areEqual("Opus 5.6,Opus 5.6,Auto,Auto,gone", [null, "opus-5-6", "auto", "low", "gone"].map(t => names.modelName(t)).join(","));
    Assert.isNull(new ModelNames([]).modelName(null));
  }

  @TestMethod
  public namesAnEffortOrTheOneTheModelRunsWithWhenNoneIsChosen(): void {
    const names = ModelNamesTests.names;

    Assert.areEqual("Deep,Medium,Max,Low,High", [names.effortName(null, "high"), names.effortName("default", null), names.effortName("auto", null),
      names.effortName("low", null), names.effortName("gone", "high")].join(","));
    Assert.isNull(names.effortName("gone", null));
  }

  @TestMethod
  public namesASpeedTheModelListsAndAnyOtherByItsId(): void {
    Assert.areEqual("Quick,Slow", [ModelNamesTests.names.speedName(null, "fast"), ModelNamesTests.names.speedName("gone", "slow")].join(","));
  }
}
