/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { AutomationMode, AutomationModes, Resources } from "@noldova/teamrun.core";
import { AutomationModeLevel, SenderAutomation } from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import { FakeProviderAdapter } from "../fixtures/fake-provider-adapter.fixture.js";

@TestClass
export class AutomationModesTests {
  @TestMethod
  public keepsToTheSavedModeOrToOneKnownToAllowNoMore(): void {
    const adapter = AutomationModesTests.adapter();
    const ids = ["read", "ask", "edit", "auto", "plain", "all", "gone"];

    const rows = ["read", "ask", "edit", "auto", "plain", "all"].map(saved => `${saved}: ${ids.map(now =>
      AutomationModes.within(adapter, now, AutomationModesTests.savedOf(adapter, saved)).map(String).join() || "-").join(" ")}`);

    Assert.areEqual([
      "read: read read read read - read -",
      "ask: read ask ask ask - ask -",
      "edit: read ask edit ask - edit -",
      "auto: read ask ask auto - auto -",
      "plain: read - - - plain - -",
      "all: read ask edit auto plain all gone"].join("\n"), rows.join("\n"));
  }

  @TestMethod
  public countsOnlyTheLevelOnAnotherKindAndWhereNoOneModeWasSaved(): void {
    const adapter = AutomationModesTests.adapter();
    const level = Resources.handOffEditsUnaskedLevel;
    const saved = [new SenderAutomation("a1", "other", "write", level), new SenderAutomation("a1", "fake", null, level), new SenderAutomation("a1", "other", null, null)];

    const kept = saved.map(t => ["read", "auto", "all"].map(u => AutomationModes.within(adapter, u, t).join() || "-").join(" "));

    Assert.areEqual("read auto edit|read auto edit|read - -", kept.join("|"));
  }

  @TestMethod
  public refusesWhereNoModeKeepsToTheSavedOne(): void {
    const adapter = AutomationModesTests.adapter();
    const saved = AutomationModesTests.savedOf(adapter, "ask");
    adapter.modeIds = ["edit", "all"];

    const error = Assert.throws(() => AutomationModes.requireWithin(adapter, "all", saved.withLevelOnly(Resources.handOffAsksLevel)), ServiceException);
    const gone = Assert.throws(() => AutomationModes.requireWithin(adapter, "all", saved), ServiceException);

    Assert.areEqual(Resources.formatAutomationModeUnkept(adapter.descriptor.displayName), error.message);
    Assert.areEqual(Resources.automationModeUnclear, gone.message);
    Assert.areEqual("edit", AutomationModes.requireWithin(adapter, "edit", new SenderAutomation("a1", "fake", "edit", Resources.handOffEditsUnaskedLevel)));
  }

  @TestMethod
  public refusesTheSavedModeOnceItMayAllowMoreThanWhenItWasSaved(): void {
    const adapter = AutomationModesTests.adapter();
    const levels = [null, Resources.handOffReadOnlyLevel, Resources.handOffAsksLevel, Resources.handOffEditsUnaskedLevel, Resources.handOffUnrestrictedLevel];

    const rows = ["read", "ask", "edit", "plain", "all"].map(id => `${id}: ${levels.map(t =>
      AutomationModes.within(adapter, id, new SenderAutomation("a1", "fake", id, t)).join() || "-").join(" ")}`);
    const raised = Assert.throws(() => AutomationModes.requireWithin(adapter, "edit", new SenderAutomation("a1", "fake", "edit", Resources.handOffAsksLevel)),
      ServiceException);

    Assert.areEqual(["read: read read read read read", "ask: - - ask ask ask", "edit: - - - edit edit", "plain: plain - - - plain", "all: - - - - all"].join("\n"), rows.join("\n"));
    Assert.areEqual(Resources.automationModeRaised, raised.message);
  }

  @TestMethod
  @TestData("fake", "ask", 2, true)
  @TestData("fake", "ask", 1, false)
  @TestData("fake", "ask", 0, false)
  @TestData("fake", "ask", null, true)
  @TestData("fake", "edit", 2, false)
  @TestData("other", "ask", 2, false)
  public tellsWhetherAModeMayAllowMoreNow(kind: string, id: string, level: number | null, isRaised: boolean): void {
    Assert.areEqual(isRaised, new AutomationMode("fake", "ask", 1, "Ask").isRaisedTo(new AutomationMode(kind, id, level, "Ask")));
  }

  @TestMethod
  @TestData("fake", "ask", 1, true)
  @TestData("fake", "ask", 2, false)
  @TestData("fake", "edit", 1, false)
  @TestData("other", "ask", 1, false)
  @TestData(null, null, null, false)
  public knowsWhetherItIsJustWhatAPersonSaw(kind: string | null, id: string | null, level: number | null, isAt: boolean): void {
    Assert.areEqual(isAt, new AutomationMode("fake", "ask", 1, "Ask").isAt(Object.isNull(kind) ? null : new AutomationModeLevel(kind, id, level)));
  }

  @TestMethod
  public knowsAModeAsLowerOnlyWhereBothAreKnownOrItOnlyReads(): void {
    const adapter = AutomationModesTests.adapter();
    const pairs: readonly (readonly [string, string])[] = [["ask", "edit"], ["edit", "ask"], ["edit", "auto"], ["read", "plain"], ["ask", "plain"], ["plain", "edit"], ["plain", "all"]];

    Assert.areEqual("true,false,false,true,false,false,true", pairs.map(([id, other]) => AutomationModes.isLower(adapter, id, other)).join());
  }

  private static savedOf(adapter: FakeProviderAdapter, id: string): SenderAutomation {
    return new SenderAutomation("a1", "fake", id, AutomationModes.levelOf(adapter, id));
  }

  private static adapter(): FakeProviderAdapter {
    const adapter = new FakeProviderAdapter();
    adapter.modeIds = ["read", "ask", "edit", "auto", "plain", "all"];
    adapter.readOnlyModes = ["read"];
    adapter.asksBeforeEditsModes = ["ask"];
    adapter.editsUnaskedModes = ["edit", "auto"];
    adapter.unrestrictedModes = ["all"];
    return adapter;
  }
}
