/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ModeLevels } from "@noldova/teamrun.core";

import { FakeProviderAdapter } from "../fixtures/fake-provider-adapter.fixture.js";

@TestClass
export class ModeLevelsTests {
  private static readonly readOnly: number = 0;
  private static readonly asks: number = 1;
  private static readonly editsUnasked: number = 2;
  private static readonly unrestricted: number = 3;

  @TestMethod
  public levelsEachModeByWhatItAllowsAnUnmarkedOneAsAskingAndAnUnlistedOneAsReadOnly(): void {
    const adapter = ModeLevelsTests.adapter();

    const levels = [null, "read", "ask", "plain", "edit", "all", "gone"].map(t => ModeLevels.levelOf(adapter, t));

    Assert.areEqual([ModeLevelsTests.editsUnasked, ModeLevelsTests.readOnly, ModeLevelsTests.asks, ModeLevelsTests.asks,
      ModeLevelsTests.editsUnasked, ModeLevelsTests.unrestricted, ModeLevelsTests.readOnly].join(","), levels.join(","));
  }

  @TestMethod
  public countsAModeThatIsUnmarkedOrUnlistedAsAllowingEverythingAtMost(): void {
    const adapter = ModeLevelsTests.adapter();

    const levels = [null, "read", "ask", "plain", "edit", "all", "gone"].map(t => ModeLevels.mostOf(adapter, t));

    Assert.areEqual([ModeLevelsTests.unrestricted, ModeLevelsTests.readOnly, ModeLevelsTests.asks, ModeLevelsTests.unrestricted,
      ModeLevelsTests.editsUnasked, ModeLevelsTests.unrestricted, ModeLevelsTests.unrestricted].join(","), levels.join(","));
  }

  @TestMethod
  public translatesToTheDefaultAtTheCeilingsLevelElseTheFirstElseTheHighestBelowItAndNeverToThePlanMode(): void {
    const adapter = ModeLevelsTests.adapter();
    const levels = [ModeLevelsTests.unrestricted, ModeLevelsTests.editsUnasked, ModeLevelsTests.asks, ModeLevelsTests.readOnly];

    const translated = levels.map(t => String(ModeLevels.translate(adapter, t)));
    adapter.modeIds = ["edit", "plan"];
    const noReadOnly = ModeLevels.translate(adapter, ModeLevelsTests.readOnly);

    Assert.areEqual("plain,edit,ask,read", translated.join(","));
    Assert.isNull(noReadOnly);
  }

  @TestMethod
  public findsTheModeThatAllowsTheLeastBesideThePlanMode(): void {
    const adapter = ModeLevelsTests.adapter();
    const planning = new FakeProviderAdapter();
    planning.modeIds = ["plan"];
    planning.planMode = "plan";

    Assert.areEqual("read,null", [ModeLevels.lowestOf(adapter), ModeLevels.lowestOf(planning)].map(String).join(","));
  }

  @TestMethod
  public allowsALaunchOnlyInAListedModeOtherThanThePlanModeWithinTheCeiling(): void {
    const adapter = ModeLevelsTests.adapter();
    const empty = new FakeProviderAdapter();

    const allowed = [null, "read", "plan", "gone", "all"].map(t => ModeLevels.allows(adapter, t, ModeLevelsTests.editsUnasked));

    Assert.areEqual("true,true,false,false,false", allowed.join(","));
    Assert.isFalse(ModeLevels.allows(empty, null, ModeLevelsTests.unrestricted));
  }

  @TestMethod
  public readsAFallbacksUnmarkedModeAsUnrestrictedSoItFitsOnlyAnUnrestrictedCeiling(): void {
    const adapter = new FakeProviderAdapter();
    adapter.modeIds = ["yolo", "plain"];

    const translated = [ModeLevelsTests.unrestricted, ModeLevelsTests.editsUnasked, ModeLevelsTests.asks].map(t => String(ModeLevels.translate(adapter, t)));
    const allowed = [ModeLevelsTests.unrestricted, ModeLevelsTests.editsUnasked, ModeLevelsTests.asks].map(t => ModeLevels.allows(adapter, "yolo", t));

    Assert.areEqual("yolo,null,null", translated.join(","));
    Assert.areEqual("true,false,false", allowed.join(","));
    Assert.areEqual(ModeLevelsTests.asks, ModeLevels.levelOf(adapter, "yolo"));
  }

  @TestMethod
  public levelsAModeByItsMarksAndNoModeOrAnUnmarkedOneAtTheLevelAskedFor(): void {
    const modes = ModeLevelsTests.adapter().modes;

    const levels = ["read", "ask", "edit", "all", "plain"].map(t => ModeLevels.of(modes.find(m => m.id === t) ?? null, ModeLevelsTests.unrestricted));

    Assert.areEqual([ModeLevelsTests.readOnly, ModeLevelsTests.asks, ModeLevelsTests.editsUnasked, ModeLevelsTests.unrestricted,
      ModeLevelsTests.unrestricted].join(","), levels.join(","));
    Assert.areEqual(ModeLevelsTests.asks, ModeLevels.of(null, ModeLevelsTests.asks));
  }

  @TestMethod
  public choosesTheFirstModeWithTheHighestLevelAtOrUnderALevelCountingAnUnmarkedOneAsUnrestricted(): void {
    const modes = ModeLevelsTests.adapter().modes;

    const chosen = [ModeLevelsTests.unrestricted, ModeLevelsTests.editsUnasked, ModeLevelsTests.asks, ModeLevelsTests.readOnly]
      .map(t => ModeLevels.highestUpTo(modes, t)?.id ?? null);

    Assert.areEqual("plain,edit,ask,read", chosen.join(","));
    Assert.isNull(ModeLevels.highestUpTo(modes.filter(t => t.id === "all"), ModeLevelsTests.editsUnasked));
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
