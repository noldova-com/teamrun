/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { AutomationModes, Resources } from "@noldova/teamrun.core";
import { SenderAutomation } from "@noldova/teamrun.protocol";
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

    const error = Assert.throws(() => AutomationModes.requireWithin(adapter, "all", saved), ServiceException);

    Assert.areEqual(Resources.formatAutomationModeUnkept(adapter.descriptor.displayName), error.message);
    Assert.areEqual("edit", AutomationModes.requireWithin(adapter, "edit", new SenderAutomation("a1", "fake", "edit", Resources.handOffEditsUnaskedLevel)));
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
