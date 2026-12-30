/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { CommandRun, NotificationSeverity, QualifiedName } from "@noldova/desktop.protocol";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import {
  Automation,
  AutomationRepeat,
  AutomationRule,
  AutomationRun,
  AutomationRunState,
  AutomationsPayload,
  AutomationTime,
  Event,
  EventName,
  Message,
  MessageAuthor,
  MessageStatus,
  ObservedSettings,
  Provenance,
  RequestedSettings
} from "@noldova/teamrun.protocol";
import { AutomationNotices, Resources } from "@noldova/teamrun.runtime";

import { MemoryModuleDatabase } from "../fixtures/memory-module-database.fixture.js";
import { RecordingPartContext } from "../fixtures/recording-part-context.fixture.js";
import { ShownWindows } from "../fixtures/shown-windows.fixture.js";

@TestClass
export class AutomationNoticesTests {
  private static readonly time: string = new Date(2026, 11, 28, 9).toISOString();

  @TestMethod
  public tellsOnceThatARunWaitsAndOpensItsChatUntilTheRunWaitsNoLonger(): void {
    using database = new MemoryModuleDatabase();
    const context = new RecordingPartContext("/module", database);
    using notices = new AutomationNotices(context, new ShownWindows(), []);

    notices.onEvent(AutomationNoticesTests.changed(AutomationRunState.Working));
    const working = context.shownNotices().length;
    notices.onEvent(AutomationNoticesTests.changed(AutomationRunState.WaitsForPerson));
    notices.onEvent(AutomationNoticesTests.changed(AutomationRunState.WaitsForPerson));
    const posted = context.shownNotices();
    notices.onEvent(AutomationNoticesTests.changed(AutomationRunState.Done));

    Assert.areEqual(0, working);
    Assert.areEqual(JSON.stringify([["teamrun.automationWaits", "r1", Resources.formatAutomationWaits("Morning check"), Resources.automationWaitsText,
      NotificationSeverity.Warning]]), JSON.stringify(posted.map(t => [t.kind.text, t.key, t.title, t.text, t.severity])));
    Assert.areEqual(JSON.stringify(new CommandRun(QualifiedName.parse("teamrun.openChat"), { chatId: "c1" }).toJson()),
      JSON.stringify(posted[0]?.open?.toJson()));
    Assert.areEqual(0, context.shownNotices().length);
  }

  @TestMethod
  public saysNothingWhileAWindowShowsTheChatAndGoesOnceOneDoes(): void {
    using database = new MemoryModuleDatabase();
    const context = new RecordingPartContext("/module", database);
    const windows = new ShownWindows();
    using notices = new AutomationNotices(context, windows, []);

    notices.onEvent(AutomationNoticesTests.changed(AutomationRunState.WaitsForPerson));
    windows.show("c2");
    const hidden = context.shownNotices().length;
    windows.show("c1");
    const shown = context.shownNotices().length;
    notices.onEvent(AutomationNoticesTests.changed(AutomationRunState.Working));
    notices.onEvent(AutomationNoticesTests.changed(AutomationRunState.WaitsForPerson));

    Assert.areEqual("1,0,0", [hidden, shown, context.shownNotices().length].join());
  }

  @TestMethod
  @TestData("m1")
  @TestData("m2")
  public tellsOfASecondRequestWhenTheRunNeverSaidThatItWorkedInBetween(replyId: string): void {
    using database = new MemoryModuleDatabase();
    const context = new RecordingPartContext("/module", database);
    using notices = new AutomationNotices(context, new ShownWindows(), []);
    const reply = (id: string, status: MessageStatus, questionId: string | null = "m0"): number => {
      notices.onEvent(AutomationNoticesTests.updated(id, status, questionId));
      return context.shownNotices().length;
    };

    const early = reply("m1", MessageStatus.AwaitingApproval);
    notices.onEvent(AutomationNoticesTests.changed(AutomationRunState.Working));
    const others = [reply("m8", MessageStatus.AwaitingApproval, "m7"), reply("m9", MessageStatus.AwaitingApproval, null)];
    reply("m1", MessageStatus.Running);
    const first = reply(replyId, MessageStatus.AwaitingApproval);
    notices.onEvent(AutomationNoticesTests.changed(AutomationRunState.WaitsForPerson));
    const answered = reply(replyId, MessageStatus.Running);
    notices.onEvent(AutomationNoticesTests.changed(AutomationRunState.WaitsForPerson));
    const between = context.shownNotices().length;
    const second = reply(replyId, MessageStatus.AwaitingApproval);
    const again = reply(replyId, MessageStatus.AwaitingApproval);
    const ended = reply(replyId, MessageStatus.Completed);

    Assert.areEqual("0,0,0,1,0,0,1,1,0", [early, ...others, first, answered, between, second, again, ended].join());
    Assert.areEqual(2, context.notifications.length);
  }

  @TestMethod
  public tellsOnceWhyAnAutomationTurnedItselfOffAndOpensTheAutomations(): void {
    using database = new MemoryModuleDatabase();
    const context = new RecordingPartContext("/module", database);
    using notices = new AutomationNotices(context, new ShownWindows(), [AutomationNoticesTests.automation(true, null)]);

    notices.onEvent(AutomationNoticesTests.listed(AutomationNoticesTests.automation(true, "Waits for usage.")));
    const working = context.notifications.length;
    notices.onEvent(AutomationNoticesTests.listed(AutomationNoticesTests.automation(false, "It failed.")));
    notices.onEvent(AutomationNoticesTests.listed(AutomationNoticesTests.automation(false, "It failed.")));

    Assert.areEqual("0,1", [working, context.notifications.length].join());
    Assert.areEqual(JSON.stringify([["teamrun.automationOff", "a1", Resources.formatAutomationOff("Morning check"), "It failed.", NotificationSeverity.Error]]),
      JSON.stringify(context.shownNotices().map(t => [t.kind.text, t.key, t.title, t.text, t.severity])));
    Assert.areEqual(JSON.stringify(new CommandRun(QualifiedName.parse("teamrun.showAutomations"), { automationId: "a1" }).toJson()),
      JSON.stringify(context.shownNotices()[0]?.open?.toJson()));
  }

  @TestMethod
  @TestData("turned on again")
  @TestData("deleted")
  public takesTheReasonBackOnceTheAutomationIsTurnedOnAgainOrDeleted(change: string): void {
    using database = new MemoryModuleDatabase();
    const context = new RecordingPartContext("/module", database);
    using notices = new AutomationNotices(context, new ShownWindows(), [AutomationNoticesTests.automation(true, null)]);
    notices.onEvent(AutomationNoticesTests.listed(AutomationNoticesTests.automation(false, "It failed.")));
    const told = context.shownNotices().length;

    notices.onEvent(change === "deleted" ? AutomationNoticesTests.listed() : AutomationNoticesTests.listed(AutomationNoticesTests.automation(true, null)));

    Assert.areEqual("1,0", [told, context.shownNotices().length].join());
  }

  @TestMethod
  public saysNothingOfAnAutomationThePersonTurnedOffOrThatWasOffBefore(): void {
    using database = new MemoryModuleDatabase();
    const context = new RecordingPartContext("/module", database);
    using switched = new AutomationNotices(context, new ShownWindows(), [AutomationNoticesTests.automation(true, null)]);
    using started = new AutomationNotices(context, new ShownWindows(), [AutomationNoticesTests.automation(false, "It failed.")]);

    switched.onEvent(AutomationNoticesTests.listed(AutomationNoticesTests.automation(false, null)));
    started.onEvent(AutomationNoticesTests.listed(AutomationNoticesTests.automation(false, "It failed.")));
    started.onEvent(new Event(EventName.StateInvalidated, null));

    Assert.areEqual(0, context.notifications.length);
  }

  @TestMethod
  public saysNothingOfAWaitingRunWithoutAChat(): void {
    using database = new MemoryModuleDatabase();
    const context = new RecordingPartContext("/module", database);
    using notices = new AutomationNotices(context, new ShownWindows(), []);
    const run = new AutomationRun("r1", "a1", "Morning check", AutomationRunState.WaitsForPerson, AutomationNoticesTests.time, null, null, null, null, null);

    notices.onEvent(new Event(EventName.AutomationsChanged, new AutomationsPayload([], [run], false).toJson()));

    Assert.areEqual(0, context.notifications.length);
  }

  @TestMethod
  public takesEveryNoticeBackOnDisposal(): void {
    using database = new MemoryModuleDatabase();
    const context = new RecordingPartContext("/module", database);
    const windows = new ShownWindows();
    const notices = new AutomationNotices(context, windows, [AutomationNoticesTests.automation(true, null)]);
    notices.onEvent(AutomationNoticesTests.listed(AutomationNoticesTests.automation(false, "It failed.")));
    notices.onEvent(AutomationNoticesTests.changed(AutomationRunState.WaitsForPerson, AutomationNoticesTests.automation(false, "It failed.")));
    const told = context.shownNotices().length;

    notices[Symbol.dispose]();

    Assert.areEqual("2,0,0", [told, context.shownNotices().length, windows.listeners.size].join());
  }

  @TestMethod
  public writesARefusedNoticeToTheLogByItsKindAlone(): void {
    using database = new MemoryModuleDatabase();
    const context = new RecordingPartContext("/module", database);
    using notices = new AutomationNotices(context, new ShownWindows(), [AutomationNoticesTests.automation(true, null)]);
    context.notificationFailure = new TypeError("refused");

    notices.onEvent(AutomationNoticesTests.changed(AutomationRunState.WaitsForPerson, AutomationNoticesTests.automation(false, "It failed.")));
    notices.onEvent(AutomationNoticesTests.changed(AutomationRunState.Done));

    Assert.areEqual([Resources.formatNoticeNotPosted("teamrun.automationOff", "TypeError"),
      Resources.formatNoticeNotPosted("teamrun.automationWaits", "TypeError")].join("|"), context.lines.join("|"));
  }

  private static automation(isOn: boolean, note: string | null): Automation {
    return new Automation("a1", new AutomationRule("Morning check", "t1", null, null, "Look at what is new.", null,
      new AutomationTime(AutomationRepeat.Daily, "09:00", null, [], null), null), isOn, null, null, note);
  }

  private static listed(...automations: readonly Automation[]): Event {
    return new Event(EventName.AutomationsChanged, new AutomationsPayload(automations, [], false).toJson());
  }

  private static updated(id: string, status: MessageStatus, questionId: string | null): Event {
    const { time } = AutomationNoticesTests;
    const provenance = new Provenance("a1", new RequestedSettings("codex", null, null), new ObservedSettings(null, null, null, null), null, false);
    const endedAt = status === MessageStatus.Completed ? time : null;
    return new Event(EventName.MessageUpdated,
      new Message(id, "c1", 1, MessageAuthor.Provider, questionId, status, [], provenance, time, time, endedAt, [], "t1", "Ada").toJson());
  }

  private static changed(state: AutomationRunState, ...automations: readonly Automation[]): Event {
    const run = new AutomationRun("r1", "a1", "Morning check", state, AutomationNoticesTests.time, AutomationNoticesTests.time, null, null, "c1", "m1");
    return new Event(EventName.AutomationsChanged, new AutomationsPayload(automations, [run], false).toJson());
  }
}
