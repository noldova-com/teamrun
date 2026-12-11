/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ModeCeiling, Resources } from "@noldova/teamrun.core";

import { FakeProviderAdapter } from "../../fixtures/fake-provider-adapter.fixture.js";

@TestClass
export class ModeCeilingTests {
  @TestMethod
  public levelsEachModeByWhatItAllowsAnUnmarkedOneAsAskingAndAnUnlistedOneAsReadOnly(): void {
    const adapter = ModeCeilingTests.adapter();

    const levels = [null, "read", "ask", "plain", "edit", "all", "gone"].map(t => ModeCeiling.levelOf(adapter, t));

    Assert.areEqual([Resources.handOffEditsUnaskedLevel, Resources.handOffReadOnlyLevel, Resources.handOffAsksLevel, Resources.handOffAsksLevel,
      Resources.handOffEditsUnaskedLevel, Resources.handOffUnrestrictedLevel, Resources.handOffReadOnlyLevel].join(","), levels.join(","));
  }

  @TestMethod
  public translatesToTheDefaultAtTheCeilingsLevelElseTheFirstElseTheHighestBelowItAndNeverToThePlanMode(): void {
    const adapter = ModeCeilingTests.adapter();
    const levels = [Resources.handOffUnrestrictedLevel, Resources.handOffEditsUnaskedLevel, Resources.handOffAsksLevel, Resources.handOffReadOnlyLevel];

    const translated = levels.map(t => String(ModeCeiling.translate(adapter, t)));
    adapter.modeIds = ["edit", "plan"];
    const noReadOnly = ModeCeiling.translate(adapter, Resources.handOffReadOnlyLevel);

    Assert.areEqual("all,edit,ask,read", translated.join(","));
    Assert.isNull(noReadOnly);
  }

  @TestMethod
  public allowsALaunchOnlyInAListedModeOtherThanThePlanModeWithinTheCeiling(): void {
    const adapter = ModeCeilingTests.adapter();
    const empty = new FakeProviderAdapter();

    const allowed = [null, "read", "plan", "gone", "all"].map(t => ModeCeiling.allows(adapter, t, Resources.handOffEditsUnaskedLevel));

    Assert.areEqual("true,true,false,false,false", allowed.join(","));
    Assert.isFalse(ModeCeiling.allows(empty, null, Resources.handOffUnrestrictedLevel));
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
