/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ModeCeiling } from "@noldova/teamrun.core";

import { FakeProviderAdapter } from "../../fixtures/fake-provider-adapter.fixture.js";

@TestClass
export class ModeCeilingTests {
  private static readonly readOnly: number = 0;
  private static readonly asks: number = 1;
  private static readonly editsUnasked: number = 2;
  private static readonly unrestricted: number = 3;

  @TestMethod
  public levelsEachModeByWhatItAllowsAnUnmarkedOneAsAskingAndAnUnlistedOneAsReadOnly(): void {
    const adapter = ModeCeilingTests.adapter();

    const levels = [null, "read", "ask", "plain", "edit", "all", "gone"].map(t => ModeCeiling.levelOf(adapter, t));

    Assert.areEqual([ModeCeilingTests.editsUnasked, ModeCeilingTests.readOnly, ModeCeilingTests.asks, ModeCeilingTests.asks,
      ModeCeilingTests.editsUnasked, ModeCeilingTests.unrestricted, ModeCeilingTests.readOnly].join(","), levels.join(","));
  }

  @TestMethod
  public translatesToTheDefaultAtTheCeilingsLevelElseTheFirstElseTheHighestBelowItAndNeverToThePlanMode(): void {
    const adapter = ModeCeilingTests.adapter();
    const levels = [ModeCeilingTests.unrestricted, ModeCeilingTests.editsUnasked, ModeCeilingTests.asks, ModeCeilingTests.readOnly];

    const translated = levels.map(t => String(ModeCeiling.translate(adapter, t)));
    adapter.modeIds = ["edit", "plan"];
    const noReadOnly = ModeCeiling.translate(adapter, ModeCeilingTests.readOnly);

    Assert.areEqual("all,edit,ask,read", translated.join(","));
    Assert.isNull(noReadOnly);
  }

  @TestMethod
  public allowsALaunchOnlyInAListedModeOtherThanThePlanModeWithinTheCeiling(): void {
    const adapter = ModeCeilingTests.adapter();
    const empty = new FakeProviderAdapter();

    const allowed = [null, "read", "plan", "gone", "all"].map(t => ModeCeiling.allows(adapter, t, ModeCeilingTests.editsUnasked));

    Assert.areEqual("true,true,false,false,false", allowed.join(","));
    Assert.isFalse(ModeCeiling.allows(empty, null, ModeCeilingTests.unrestricted));
  }

  private static adapter(): FakeProviderAdapter {
    const adapter = new FakeProviderAdapter();
    adapter.modeIds = ["edit", "read", "ask", "plain", "all", "plan", "edit2"];
    adapter.editsUnaskedModes = ["edit", "edit2"];
    adapter.readOnlyModes = ["read", "plan"];
    adapter.asksBeforeEditsModes = ["ask"];
    adapter.unrestrictedModes = ["all"];
    adapter.planMode = "plan";
    return adapter;
  }
}
