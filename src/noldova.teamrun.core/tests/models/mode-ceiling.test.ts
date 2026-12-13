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
import { RequestedSettings } from "@noldova/teamrun.protocol";

import { CountingCeilingWatcher } from "../fixtures/counting-ceiling-watcher.fixture.js";
import { FakeProviderAdapter } from "../fixtures/fake-provider-adapter.fixture.js";

@TestClass
export class ModeCeilingTests {
  @TestMethod
  public readsTheLevelAndNameOfTheModeATurnLaunchedInAndCountsAModeOrKindNoAdapterListsAsReadOnly(): void {
    const adapter = ModeCeilingTests.adapter();
    const empty = new FakeProviderAdapter("empty");

    const ceilings = [
      ModeCeiling.of([adapter], ModeCeilingTests.requested("fake", null)),
      ModeCeiling.of([adapter], ModeCeilingTests.requested("fake", "bypass")),
      ModeCeiling.of([adapter], ModeCeilingTests.requested("fake", "gone")),
      ModeCeiling.of([adapter], ModeCeilingTests.requested("missing", "bypass")),
      ModeCeiling.of([adapter, empty], ModeCeilingTests.requested("empty", null)),
      ModeCeiling.readOnly()
    ];

    Assert.areEqual(JSON.stringify([[1, "ask"], [3, "bypass"], [0, Resources.formatHandOffModeUnlisted("gone")], [0, Resources.handOffModeUnknown],
      [0, Resources.handOffModeUnknown], [0, Resources.handOffModeUnknown]]), JSON.stringify(ceilings.map(t => [t.level, t.name])));
  }

  @TestMethod
  public holdsATurnThatPlansFirstAtItsPlanModeForTheWholeTurnWhenItsProviderHasOne(): void {
    const listed = ModeCeilingTests.adapter();
    const unlisted = ModeCeilingTests.adapter();
    unlisted.planMode = "planning";
    const blank = ModeCeilingTests.adapter();
    blank.planMode = " ";
    const none = ModeCeilingTests.adapter();
    none.planMode = null;
    const ceilings = [listed, unlisted, blank, none].map(t => ModeCeiling.of([t], new RequestedSettings("fake", null, null, null, "edits", true)));

    Assert.areEqual(JSON.stringify([[0, "plan"], [0, "planning"], [2, "edits"], [2, "edits"]]), JSON.stringify(ceilings.map(t => [t.level, t.name])));
  }

  @TestMethod
  public lowersToPlanningOnceWhenPlanFirstIsTurnedOnTellingOnlyItsWatchersAndNeverWithoutAPlanMode(): void {
    const ceiling = new ModeCeiling(2, "edits", "plan");
    const kept = new ModeCeiling(2, "edits");
    const watcher = new CountingCeilingWatcher();
    const gone = new CountingCeilingWatcher();
    ceiling.watch(watcher);
    ceiling.watch(gone);
    kept.watch(watcher);
    ceiling.unwatch(gone);

    ceiling.planFirst();
    ceiling.planFirst();
    kept.planFirst();

    Assert.areEqual(JSON.stringify([[0, "plan"], [2, "edits"], 1, 0]), JSON.stringify([[ceiling.level, ceiling.name], [kept.level, kept.name], watcher.lowered,
      gone.lowered]));
  }

  @TestMethod
  public liftsAPlanningCeilingOnlyOnceItsSessionReportsLeavingPlanForAListedModeOtherThanPlanToThatModesLevel(): void {
    const ceiling = ModeCeiling.of([ModeCeilingTests.adapter()], new RequestedSettings("fake", null, null, null, "edits", true));
    const working = ModeCeiling.of([ModeCeilingTests.adapter()], ModeCeilingTests.requested("fake", "edits"));
    const read = (): readonly (number | string)[] => [ceiling.level, ceiling.name];
    const steps: (readonly (number | string)[])[] = [];

    ceiling.leavePlan("gone");
    steps.push(read());
    ceiling.leavePlan("plan");
    steps.push(read());
    ceiling.leavePlan("bypass");
    steps.push(read());
    ceiling.leavePlan("ask");
    steps.push(read());
    ceiling.planFirst();
    steps.push(read());
    ceiling.leavePlan("ask");
    steps.push(read());
    working.leavePlan("bypass");

    Assert.areEqual(JSON.stringify([[0, "plan"], [0, "plan"], [3, "bypass"], [3, "bypass"], [0, "plan"], [1, "ask"], [2, "edits", false]]),
      JSON.stringify([...steps, [working.level, working.name, working.isPlanning]]));
  }

  private static adapter(): FakeProviderAdapter {
    const adapter = new FakeProviderAdapter();
    adapter.modeIds = ["ask", "edits", "plan", "bypass"];
    adapter.asksBeforeEditsModes = ["ask"];
    adapter.editsUnaskedModes = ["edits"];
    adapter.readOnlyModes = ["plan"];
    adapter.unrestrictedModes = ["bypass"];
    adapter.planMode = "plan";
    return adapter;
  }

  private static requested(kind: string, mode: string | null): RequestedSettings {
    return new RequestedSettings(kind, null, null, null, mode);
  }
}
