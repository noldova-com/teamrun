/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { HelperPlanner, ModeGate, ModeGateCeiling, ModeGateItem, ModeGatePath, Resources } from "@noldova/teamrun.core";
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
  public async refusesAnAskOrASendWithoutStoppingTheRunWhenTheTeammatesModeOnlyReads(): Promise<void> {
    const gate = ModeGateTests.gate(ModeGateTests.readOnly, false);

    const verdicts = await Promise.all([ModeGatePath.Grant, ModeGatePath.Send, ModeGatePath.ApprovalDecision, ModeGatePath.Steer]
      .map(t => gate.verdictAsync(ModeGateTests.item("read", false, t))));
    const stopping = await gate.verdictAsync(ModeGateTests.item("edit", false, ModeGatePath.Grant));

    const readOnly = Resources.formatGrantReadOnly("Bob", "Fake provider");
    Assert.areEqual([readOnly, readOnly, readOnly, ""].join("|"), verdicts.map(t => t.refusal ?? "").join("|"));
    Assert.isFalse(verdicts.some(t => t.stops));
    Assert.areEqual(`${Resources.formatModeCeilingChanged("Bob", "Fake provider")} true`, `${stopping.refusal ?? ""} ${String(stopping.stops)}`);
  }

  @TestMethod
  public async refusesAnAskForAReadOnlyOwnModeOnlyWhenTheOwnKindListsModes(): Promise<void> {
    const listing = ModeGateTests.adapter();
    const bare = new FakeProviderAdapter();
    const gate = (adapter: FakeProviderAdapter, mode: string | null): ModeGate =>
      new ModeGate(() => adapter, () => Promise.resolve(new ModeGateCeiling("Bob", ModeGateTests.readOnly, false, "fake", mode)));

    const listed = await gate(listing, "read").verdictAsync(ModeGateTests.item("read", false, ModeGatePath.Grant));
    const unlisted = await gate(bare, null).verdictAsync(ModeGateTests.item(null, false, ModeGatePath.Grant));

    Assert.areEqual(Resources.formatGrantReadOnly("Bob", "Fake provider"), listed.refusal);
    Assert.isNull(unlisted.refusal);
  }

  @TestMethod
  public async refusesACommandAskWithoutStoppingTheRunWhileItPlansButPassesItsPlanExit(): Promise<void> {
    const gate = ModeGateTests.gate(ModeGateTests.unrestricted, false);

    const command = await gate.verdictAsync(ModeGateTests.item("read", true, ModeGatePath.ApprovalDecision));
    const exit = await gate.verdictAsync(ModeGateTests.item("read", true, ModeGatePath.PlanExit));

    Assert.areEqual(`${Resources.formatGrantWhilePlanning("Bob", "Fake provider")} false`, `${command.refusal ?? ""} ${String(command.stops)}`);
    Assert.isNull(exit.refusal);
    Assert.areEqual("0:0", exit.generation);
  }

  @TestMethod
  public async refusesAPlanExitAndStopsTheRunWhenTheWorkingModeIsAboveTheCeiling(): Promise<void> {
    const gate = ModeGateTests.gate(ModeGateTests.asks, false);

    const exit = await gate.verdictAsync(ModeGateTests.item("all", true, ModeGatePath.PlanExit));

    Assert.areEqual(`${ModeGateTests.changed} true`, `${exit.refusal ?? ""} ${String(exit.stops)}`);
  }

  @TestMethod
  public async passesATurnThatLeftItsPlanOnceThePlanFirstIsOnAndAnAskItAllows(): Promise<void> {
    const gate = ModeGateTests.gate(ModeGateTests.unrestricted, true);

    const turn = await gate.passAsync(ModeGateTests.item("all", false, ModeGatePath.TurnStart, true));
    const ask = await gate.verdictAsync(ModeGateTests.item("all", false, ModeGatePath.ApprovalDecision, true));

    Assert.isNull(turn);
    Assert.isNull(ask.refusal);
  }

  @TestMethod
  public async routesADecisionOnTheKindsPlanCardAsAPlanExitAndAnyOtherAsAnApprovalDecision(): Promise<void> {
    const adapter = ModeGateTests.adapter();
    adapter.planExitKind = "ExitPlan";
    const gate = new ModeGate(() => adapter, () => Promise.resolve(null));

    Assert.areEqual(ModeGatePath.PlanExit, gate.decisionPathOf("fake", "ExitPlan"));
    Assert.areEqual(ModeGatePath.ApprovalDecision, gate.decisionPathOf("fake", "Bash"));
  }

  @TestMethod
  public async checksAgainWhenTheTeammatesModeChangesWhileTheCeilingIsRead(): Promise<void> {
    const item = ModeGateTests.item("edit", false);
    const levels = [ModeGateTests.unrestricted, ModeGateTests.readOnly];
    const read: number[] = [];
    const gate: ModeGate = new ModeGate(() => ModeGateTests.adapter(), () => {
      const level = levels[read.length] ?? ModeGateTests.readOnly;
      read.push(level);
      if (read.length === 1)
        gate.changed(null, "chat");
      return Promise.resolve(new ModeGateCeiling("Bob", level, false, null, null));
    });
    const before = gate.generationOf(item);

    const refusal = await gate.passAsync(item);
    gate.changed("bob", null);

    Assert.areEqual(2, read.length);
    Assert.areEqual(ModeGateTests.changed, refusal);
    Assert.areEqual("0:0", before);
    Assert.areEqual("0:1", gate.generationOf(item));
  }

  @TestMethod
  public async versionsAHelpersAskByItsHandedTeammateToo(): Promise<void> {
    const gate = ModeGateTests.gate(ModeGateTests.unrestricted, true);
    const plain = ModeGateTests.item("all", true, ModeGatePath.Grant);
    const helper = new ModeGateItem(ModeGatePath.Grant, plain.reply, "fake", "all", true, false, new HelperPlanner("dana", "fake", true));

    const before = `${gate.generationOf(plain)} ${gate.generationOf(helper)}`;
    gate.changed("dana", null);

    Assert.areEqual("0:0 0:0:0", before);
    Assert.areEqual("0:0 0:0:1", `${gate.generationOf(plain)} ${gate.generationOf(helper)}`);
    Assert.areEqual(Resources.formatGrantWhilePlanning("Bob", "Fake provider"), await gate.passAsync(helper));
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

  private static item(mode: string | null, planning: boolean, path: ModeGatePath = ModeGatePath.TurnStart, leftPlan: boolean = false): ModeGateItem {
    const requested = new RequestedSettings("fake", null, null);
    const provenance = new Provenance(null, requested, new ObservedSettings(null, null, null, null), null, false);
    const reply = new Message("gated", "chat", 0, MessageAuthor.Provider, null, MessageStatus.Pending, [], provenance, "t", null, null, []);
    return new ModeGateItem(path, reply, "fake", mode, planning, leftPlan);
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
