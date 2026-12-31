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
import { type ProviderMode, RequestedSettings } from "@noldova/teamrun.protocol";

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
  public liftsAPlanningCeilingOnlyOnceItsSessionReportsLeavingPlanForAListedModeAndNeverAboveItsOwnMode(): void {
    const ceiling = ModeCeiling.of([ModeCeilingTests.adapter()], new RequestedSettings("fake", null, null, null, "edits", true));
    const working = ModeCeiling.of([ModeCeilingTests.adapter()], ModeCeilingTests.requested("fake", "edits"));
    const read = (): readonly (number | string)[] => [ceiling.level, ceiling.name];
    const steps: (readonly (number | string)[])[] = [];

    ceiling.leavePlan("gone", 0);
    steps.push(read());
    ceiling.leavePlan("plan", 0);
    steps.push(read());
    ceiling.leavePlan("bypass", 0);
    steps.push(read());
    ceiling.leavePlan("ask", 0);
    steps.push(read());
    ceiling.planFirst();
    steps.push(read());
    ceiling.leavePlan("ask", ceiling.grantLeave());
    steps.push(read());
    working.leavePlan("bypass", working.grantLeave());

    Assert.areEqual(JSON.stringify([[0, "plan"], [0, "plan"], [2, "edits"], [2, "edits"], [0, "plan"], [1, "ask"], [2, "edits", false]]),
      JSON.stringify([...steps, [working.level, working.name, working.isPlanning]]));
  }

  @TestMethod
  public lowersItsWorkModeAtOnceAndRaisesItOnlyForAModeTheRunningTurnTook(): void {
    const adapter = ModeCeilingTests.adapter();
    const modeOf = (id: string): ProviderMode => {
      const mode = adapter.modes.find(t => t.id === id);
      Assert.isDefined(mode);
      return mode;
    };
    const ceiling = ModeCeiling.of([adapter], ModeCeilingTests.requested("fake", "bypass"));
    const planning = ModeCeiling.of([adapter], new RequestedSettings("fake", null, null, null, "bypass", true));
    const unlisted = ModeCeiling.of([adapter], ModeCeilingTests.requested("fake", "gone"));
    const watcher = new CountingCeilingWatcher();
    ceiling.watch(watcher);
    planning.watch(watcher);
    const steps: (string | null | boolean | number)[] = [];

    steps.push(ceiling.restrict(modeOf("edits")), ceiling.mode?.id ?? null, watcher.lowered);
    steps.push(ceiling.restrict(modeOf("bypass")), ceiling.mode?.id ?? null, watcher.lowered);
    ceiling.takeMode("bypass");
    steps.push(ceiling.mode?.id ?? null, ceiling.level);
    steps.push(planning.restrict(modeOf("ask")), planning.level, watcher.lowered);
    planning.takeMode("bypass");
    planning.takeMode("gone");
    steps.push(planning.mode?.id ?? null);
    planning.leavePlan("bypass", planning.grantLeave());
    steps.push(planning.mode?.id ?? null, planning.name);
    steps.push(unlisted.restrict(modeOf("ask")), unlisted.mode?.id ?? null);

    Assert.areEqual(JSON.stringify([true, "edits", 1, false, "edits", 1, "bypass", 3, true, 0, 1, "ask", "ask", "ask", false, null]), JSON.stringify(steps));
  }

  @TestMethod
  public keepsAPlanningCeilingWhenPlanFirstIsTurnedOnAgainWhileAGrantedLeaveIsPending(): void {
    const ceiling = ModeCeiling.of([ModeCeilingTests.adapter()], new RequestedSettings("fake", null, null, null, "edits", true));
    const steps: (readonly (number | string | boolean)[])[] = [];

    const pending = ceiling.grantLeave();
    ceiling.planFirst();
    ceiling.leavePlan("edits", pending);
    steps.push(ModeCeilingTests.read(ceiling));
    const regranted = ceiling.grantLeave();
    ceiling.leavePlan("edits", regranted);
    steps.push(ModeCeilingTests.read(ceiling));
    const late = ceiling.grantLeave();
    ceiling.planFirst();
    ceiling.leavePlan("bypass", late);
    steps.push(ModeCeilingTests.read(ceiling));

    Assert.areEqual(JSON.stringify([[0, "plan", true], [2, "edits", false], [0, "plan", true]]), JSON.stringify(steps));
  }

  @TestMethod
  public namesTheModeATurnThatChosePlanDirectlyLeftItForAndKeepsItsCeilingReadOnly(): void {
    const direct = ModeCeiling.of([ModeCeilingTests.adapter()], ModeCeilingTests.requested("fake", "plan"));
    const noted = ModeCeiling.of([ModeCeilingTests.adapter()], ModeCeilingTests.requested("fake", "plan"));
    const steps: (readonly (number | string | boolean)[])[] = [];
    const read = (ceiling: ModeCeiling): number => steps.push([ceiling.runningName, ...ModeCeilingTests.read(ceiling)]);

    read(direct);
    direct.leavePlan("gone", direct.grantLeave());
    direct.leavePlan("plan", direct.grantLeave());
    read(direct);
    direct.leavePlan("ask", direct.grantLeave());
    read(direct);
    const stale = direct.grantLeave();
    direct.planFirst();
    direct.leavePlan("ask", stale);
    direct.noteMode("ask", stale);
    read(direct);
    noted.noteMode("plan", noted.grantLeave());
    noted.noteMode("gone", noted.grantLeave());
    read(noted);
    noted.noteMode("edits", noted.grantLeave());
    noted.noteMode("bypass", noted.grantLeave());
    read(noted);

    Assert.areEqual(JSON.stringify([["plan", 0, "plan", false], ["plan", 0, "plan", false], ["ask", 0, "plan", false], ["plan", 0, "plan", true],
      ["plan", 0, "plan", false], ["edits", 0, "plan", false]]), JSON.stringify(steps));
  }

  @TestMethod
  public namesTheModeATurnThatPlansFirstRunsInWithoutLiftingItsCeilingForAModeItsSessionOnlyNames(): void {
    const planned = ModeCeiling.of([ModeCeilingTests.adapter()], new RequestedSettings("fake", null, null, null, "edits", true));
    const working = ModeCeiling.of([ModeCeilingTests.adapter()], ModeCeilingTests.requested("fake", "edits"));
    const kept = new ModeCeiling(2, "edits");

    planned.noteMode("ask", planned.grantLeave());
    const noted = [planned.runningName, ...ModeCeilingTests.read(planned)];
    planned.leavePlan("edits", planned.grantLeave());
    working.noteMode("ask", working.grantLeave());
    kept.planFirst();

    Assert.areEqual(JSON.stringify([["ask", 0, "plan", true], ["edits", 2, "edits", false], ["edits", 2, "edits", false], ["edits", 2, "edits", false]]),
      JSON.stringify([noted, ...[planned, working, kept].map(t => [t.runningName, ...ModeCeilingTests.read(t)])]));
  }

  private static read(ceiling: ModeCeiling): readonly (number | string | boolean)[] {
    return [ceiling.level, ceiling.name, ceiling.isPlanning];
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
