/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ModeGate, ModeGateCeiling, ModeGateItem, ModeGatePath, Resources } from "@noldova/teamrun.core";
import { Message, MessageAuthor, MessageStatus, ObservedSettings, Provenance, RequestedSettings } from "@noldova/teamrun.protocol";

import { FakeProviderAdapter } from "../../fixtures/fake-provider-adapter.fixture.js";

@TestClass
export class ModeGateTests {
  private static readonly readOnly: number = 0;
  private static readonly asks: number = 1;
  private static readonly editsUnasked: number = 2;
  private static readonly unrestricted: number = 3;

  @TestMethod
  public async passesEachModeWithinTheCeilingAndThePlanModeAndRefusesAModeAboveIt(): Promise<void> {
    const gate = ModeGateTests.gate(ModeGateTests.asks, false);

    const passed = await Promise.all([null, "read", "ask", "plan", "edit", "all"].map(t => gate.passAsync(ModeGateTests.item(t, false))));

    Assert.areEqual(["", "", "", "", ModeGateTests.changed, ModeGateTests.changed].join("|"), passed.map(t => t ?? "").join("|"));
  }

  @TestMethod
  public async refusesAnUnlistedModeAndTellsWhenTheKindHasNoModeWithinTheCeiling(): Promise<void> {
    const unlisted = await ModeGateTests.gate(ModeGateTests.asks, false).passAsync(ModeGateTests.item("gone", false));
    const unkept = await ModeGateTests.gate(ModeGateTests.readOnly, false, ["write"]).passAsync(ModeGateTests.item("write", false));

    Assert.areEqual(ModeGateTests.changed, unlisted);
    Assert.areEqual(Resources.formatModeCeilingUnkept("Bob", "Fake provider"), unkept);
  }

  @TestMethod
  public async refusesATurnThatDoesNotPlanOnceThePlanFirstIsOnAndPassesOneThatPlans(): Promise<void> {
    const gate = ModeGateTests.gate(ModeGateTests.unrestricted, true);

    const passed = await gate.passAsync(ModeGateTests.item("all", true));
    const refused = await gate.passAsync(ModeGateTests.item("all", false));

    Assert.isNull(passed);
    Assert.areEqual(Resources.formatPlanFirstTurnedOn("Bob", "Fake provider"), refused);
  }

  @TestMethod
  public async passesATurnInTheModeTheTeammateRunsInOnItsOwnKindNowEvenOneTheKindDoesNotList(): Promise<void> {
    const gate = new ModeGate(() => ModeGateTests.adapter(), () => Promise.resolve(new ModeGateCeiling("Bob", ModeGateTests.readOnly, false, "fake", "gone")));

    const own = await gate.passAsync(ModeGateTests.item("gone", false));
    const other = await gate.passAsync(ModeGateTests.item("edit", false));

    Assert.isNull(own);
    Assert.areEqual(ModeGateTests.changed, other);
  }

  @TestMethod
  public async passesEveryTurnWithNoCeilingToKeep(): Promise<void> {
    const gate = new ModeGate(() => ModeGateTests.adapter(), () => Promise.resolve(null));

    Assert.isNull(await gate.passAsync(ModeGateTests.item("all", false)));
    Assert.areEqual(ModeGateTests.editsUnasked, new ModeGateCeiling("Bob", ModeGateTests.editsUnasked, false, null, null).level);
  }

  private static get changed(): string {
    return Resources.formatModeCeilingChanged("Bob", "Fake provider");
  }

  private static gate(level: number, plansFirst: boolean, modeIds: string[] | null = null): ModeGate {
    const adapter = ModeGateTests.adapter();
    if (!Object.isNull(modeIds))
      adapter.modeIds = modeIds;
    return new ModeGate(() => adapter, () => Promise.resolve(new ModeGateCeiling("Bob", level, plansFirst, null, null)));
  }

  private static item(mode: string | null, planning: boolean): ModeGateItem {
    const requested = new RequestedSettings("fake", null, null);
    const provenance = new Provenance(null, requested, new ObservedSettings(null, null, null, null), null, false);
    const reply = new Message("gated", "chat", 0, MessageAuthor.Provider, null, MessageStatus.Pending, [], provenance, "t", null, null, []);
    return new ModeGateItem(ModeGatePath.TurnStart, reply, "fake", mode, planning);
  }

  private static adapter(): FakeProviderAdapter {
    const adapter = new FakeProviderAdapter();
    adapter.modeIds = ["read", "ask", "edit", "all", "plan"];
    adapter.readOnlyModes = ["read", "plan"];
    adapter.asksBeforeEditsModes = ["ask"];
    adapter.editsUnaskedModes = ["edit"];
    adapter.unrestrictedModes = ["all"];
    adapter.planMode = "plan";
    return adapter;
  }
}
