/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { Resources, SessionReminder, TurnReminder } from "@noldova/teamrun.core";

@TestClass
export class SessionReminderTests {
  @TestMethod
  public keepsEveryValueInItsStoredForm(): void {
    const reminder = SessionReminderTests.reminder().missed().held();

    Assert.areEqual(JSON.stringify(reminder), JSON.stringify(SessionReminder.fromJson(JSON.parse(JSON.stringify(reminder.toJson())))));
    Assert.isTrue(reminder.isMissed && reminder.isHeld);
  }

  @TestMethod
  @TestData("one-time, due after the session opened", false, true, 500, 100, "s-1", true)
  @TestData("one-time, due before the session opened", false, true, 500, 600, "s-1", false)
  @TestData("not restored, set in the open session", false, false, 500, 100, "s-1", true)
  @TestData("not restored, set in an earlier one", false, false, 500, 400, "s-1", false)
  @TestData("repeating", true, true, 500, 600, "s-1", true)
  @TestData("another session", true, true, 500, 100, "s-2", false)
  public tellsWhetherAnOpenSessionStillHoldsIt(name: string, repeats: boolean, isRestored: boolean, dueAt: number, openedAt: number, session: string,
    isHeldBy: boolean): void {
    const reminder = SessionReminderTests.reminder(repeats, isRestored, dueAt);

    Assert.areEqual(isHeldBy, reminder.isHeldBy(session, openedAt), name);
    Assert.isFalse(reminder.missed().isHeldBy(session, openedAt), name);
  }

  @TestMethod
  public keepsTheWholePromptAndADueTimeAlreadyKnownWhenALaterReportCutsThem(): void {
    const old = SessionReminderTests.reminder(false, true, 500);
    const reported = SessionReminderTests.reminder(false, true, 900, "Check").held();
    const other = SessionReminderTests.reminder(true, true, 900, "Another prompt");

    const replaced = old.held().replacedBy(reported);

    Assert.areEqual(JSON.stringify(["Check the runs", 500, false]), JSON.stringify([replaced.reminder.prompt, replaced.dueAt, replaced.isHeld]));
    Assert.areEqual(JSON.stringify(["Another prompt", 900]),
      JSON.stringify([SessionReminderTests.reminder(true).replacedBy(other)].flatMap(t => [t.reminder.prompt, t.dueAt])));
    Assert.areEqual(500, SessionReminderTests.reminder(true, true, 500).missed().replacedBy(other).dueAt);
    Assert.isFalse(SessionReminderTests.reminder(false, false).replacedBy(other).reminder.isRestored);
  }

  @TestMethod
  public expiresOnlyWhenItRepeatsAndIsOlderThanTheLongestLifetime(): void {
    const after = 100 + Resources.reminderLifetime;

    Assert.areEqual("true,false,false", [SessionReminderTests.reminder(true).isExpired(after + 1), SessionReminderTests.reminder(true).isExpired(after),
      SessionReminderTests.reminder(false).isExpired(after + 1)].join(","));
  }

  @TestMethod
  public movesOnlyARepeatingOneToItsNextRun(): void {
    const next = SessionReminderTests.reminder(true).missed().nextRun(new Date(2026, 11, 22, 8).getTime());

    Assert.areEqual(JSON.stringify([new Date(2026, 11, 23, 7).getTime(), false]), JSON.stringify([next?.dueAt, next?.isMissed]));
    Assert.isNull(SessionReminderTests.reminder(false).nextRun(0));
  }

  private static reminder(repeats: boolean = false, isRestored: boolean = true, dueAt: number = 500, prompt: string = "Check the runs"): SessionReminder {
    return new SessionReminder("r-1", "c-1", null, "fake", "s-1", "m-1", "m-1", 0, 1, 100, 300,
      new TurnReminder("c0ffee01", "0 7 * * *", repeats, prompt, isRestored, dueAt));
  }
}
