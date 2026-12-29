/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { SessionReminder, TurnReminder } from "@noldova/teamrun.core";

@TestClass
export class SessionReminderTests {
  @TestMethod
  public keepsEveryValueInItsStoredForm(): void {
    const reminder = SessionReminderTests.reminder().missed().held();

    Assert.areEqual(JSON.stringify(reminder), JSON.stringify(SessionReminder.fromJson(JSON.parse(JSON.stringify(reminder.toJson())))));
    Assert.isTrue(reminder.isMissed && reminder.isHeld);
  }

  @TestMethod
  public startsRepliesAgainOnceReleasedAndKeepsTheRest(): void {
    const reminder = SessionReminderTests.reminder(true).missed().left();

    Assert.areEqual(JSON.stringify(reminder), JSON.stringify(reminder.held().released()));
  }

  @TestMethod
  public staysCancelledThroughReportsAndRunsAndReadsOneStoredBeforeItCouldBeCancelled(): void {
    const cancelled = SessionReminderTests.reminder(true).cancelled();
    const { cancelled: _, ...earlier } = SessionReminderTests.reminder().toJson();
    const stored = SessionReminder.fromJson(JSON.parse(JSON.stringify(cancelled.toJson())));

    Assert.areEqual("true,true,true,true,false", [stored, cancelled.missed(), cancelled.replacedBy(SessionReminderTests.reminder(true, true, 900), 0),
      cancelled.nextRun(0), SessionReminder.fromJson(earlier)].map(t => t?.isCancelled).join(","));
  }

  @TestMethod
  public isHeldByNoSessionOnceTheChatLeftItsOwnAndReadsOneStoredBeforeItCouldBeLeft(): void {
    const left = SessionReminderTests.reminder(true).left();
    const { left: _, ...earlier } = SessionReminderTests.reminder().toJson();
    const stored = SessionReminder.fromJson(JSON.parse(JSON.stringify(left.toJson())));

    Assert.areEqual("true,true,false,false", [stored, left.missed(), left.replacedBy(SessionReminderTests.reminder(true, true, 900), 0),
      SessionReminder.fromJson(earlier)].map(t => t.isLeft).join(","));
    Assert.areEqual("false,true", [left, SessionReminderTests.reminder(true)].map(t => t.isHeldBy("s-1", 100)).join(","));
  }

  @TestMethod
  public knowsItsPromptAlsoWhenOnlyItsStartIsKnown(): void {
    const start = "x".repeat(1_000);

    Assert.areEqual("true,false,true", [SessionReminderTests.reminder().asks(" Check the runs\n"), SessionReminderTests.reminder().asks("Check the runs now"),
      SessionReminderTests.reminder(false, true, 500, start).asks(`${start} and more`)].join(","));
  }

  @TestMethod
  @TestData("one-time, its time passed while the session was closed", false, 600, 700, null)
  @TestData("one-time, due after the session opened", false, 400, 700, 500)
  @TestData("repeating, its missed run can still start", true, 600, 700, 500)
  @TestData("repeating, its missed run didn't start in two minutes", true, 600, 600 + 120_000, new Date(2026, 11, 23, 7).getTime())
  @TestData("the session's opening isn't known", false, null, 700, 500)
  public namesTheRunItsOpenSessionCanStartNext(name: string, repeats: boolean, opened: number | null, now: number, expected: number | null): void {
    const start = new Date(2026, 11, 22, 8).getTime();
    const at = (time: number): number => time < start ? start + time : time;
    const reminder = SessionReminderTests.reminder(repeats, true, at(500));

    Assert.areEqual(Object.isNull(expected) ? null : at(expected), reminder.askedIn(Object.isNull(opened) ? null : at(opened), at(now))?.dueAt ?? null, name);
  }

  @TestMethod
  @TestData("one-time, more than two minutes early", false, 0, -121, "0 7 * * *", false)
  @TestData("one-time, two minutes early", false, 0, -120, "0 7 * * *", true)
  @TestData("one-time, long after its time", false, 0, 36_000, "0 7 * * *", true)
  @TestData("repeating, moved on 35 minutes after its last time", true, 86_400, 2_099, "0 7 * * *", true)
  @TestData("repeating, moved on longer after its last time", true, 86_400, 2_101, "0 7 * * *", false)
  @TestData("repeating, on a schedule TeamRun can't read", true, 86_400, 0, "sometimes", false)
  public mayRunFromTwoMinutesBeforeItsTimeAndARepeatingOneForAWhileAfterItMovedOn(name: string, repeats: boolean, due: number, now: number, schedule: string,
    expected: boolean): void {
    const at = (seconds: number): number => new Date(2026, 11, 22, 7).getTime() + seconds * 1_000;
    const reminder = new SessionReminder("r-1", "c-1", null, "fake", "s-1", "m-1", "m-1", 0, 1, at(-86_400), at(0),
      new TurnReminder("c0ffee01", schedule, repeats, "Check the runs", false, at(due), null));

    Assert.areEqual(expected, reminder.mayRunAt(at(now), at(now - 2_100)), name);
  }

  @TestMethod
  @TestData("ended before its time, 35 minutes after it", 400_000, 2_600_000, true)
  @TestData("ended before its time, longer after it", 400_000, 2_600_001, false)
  @TestData("ended after its time, 35 minutes later", 700_000, 2_800_000, true)
  @TestData("ended after its time, longer later", 700_000, 2_800_001, false)
  public mayRunForAWhileAfterItEndedAndReadsOneStoredBeforeItCouldEnd(name: string, endedAt: number, now: number, expected: boolean): void {
    const waiting = SessionReminderTests.reminder(false, true, 500_000);
    const ended = waiting.startedBySelf(endedAt).ended(endedAt);
    const { endedAt: _, startedAt: __, ...earlier } = waiting.toJson();
    const stored = SessionReminder.fromJson(JSON.parse(JSON.stringify(ended.toJson())));

    Assert.areEqual(expected, stored.mayRunAt(now, now - 2_100_000), name);
    Assert.areEqual(JSON.stringify(ended), JSON.stringify(stored));
    Assert.areEqual(JSON.stringify(waiting), JSON.stringify(SessionReminder.fromJson(earlier)));
    Assert.areEqual(null, ended.replacedBy(waiting, 0).endedAt);
  }

  @TestMethod
  public knowsForAWhileThatTeamRunStartedItsRun(): void {
    const started = SessionReminderTests.reminder().startedBySelf(1_000);

    Assert.areEqual("true,false,false", [started.wasStartedBySelf(1_000), started.wasStartedBySelf(1_001),
      SessionReminderTests.reminder().wasStartedBySelf(0)].join());
  }

  @TestMethod
  public knowsThatATurnEndedItAfterTeamRunStartedAnother(): void {
    const started = SessionReminderTests.reminder().startedBySelf(1_000).ended(1_000);
    const waiting = SessionReminderTests.reminder();

    Assert.areEqual("true,false,false,false,false", [waiting.ended(1_000), waiting.ended(999), waiting, waiting.cancelled().ended(1_000), started]
      .map(t => t.endedInTurnAfter(started)).join());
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

    const replaced = old.held().replacedBy(reported, 0);

    Assert.areEqual(JSON.stringify(["Check the runs", 500, false]), JSON.stringify([replaced.reminder.prompt, replaced.dueAt, replaced.isHeld]));
    Assert.areEqual(JSON.stringify(["Another prompt", 900]),
      JSON.stringify([SessionReminderTests.reminder(true).replacedBy(other, 0)].flatMap(t => [t.reminder.prompt, t.dueAt])));
    Assert.areEqual(500, SessionReminderTests.reminder(true, true, 500).missed().replacedBy(other, 0).dueAt);
    Assert.isFalse(SessionReminderTests.reminder(false, false).replacedBy(other, 0).reminder.isRestored);
  }

  @TestMethod
  public keepsTheDueTimeOfARunThatNoSessionHasStartedAndOfOneThatIsNoLongerAhead(): void {
    const next = SessionReminderTests.reminder(true, true, 900);

    Assert.areEqual("500,900,1000", [SessionReminderTests.reminder(true).replacedBy(next, 500), SessionReminderTests.reminder(true).replacedBy(next, 499),
      SessionReminderTests.reminder(true, true, 1_000).replacedBy(next, 0)].map(t => t.dueAt).join(","));
  }

  @TestMethod
  public keepsTheDueTimeOfARunThatCameDueInTheOpenSessionUntilItIsTooLateToStart(): void {
    const grace = 35 * 60_000;
    const old = SessionReminderTests.reminder(true);
    const kept = old.replacedBy(SessionReminderTests.reminder(true, true, 9_999_999, "Check the runs", null, 500 + grace), 0);
    const last = old.replacedBy(SessionReminderTests.reminder(true, true, 9_999_999, "Check the runs", null, 499 + grace), 0);
    const next = SessionReminderTests.reminder(true, true, 9_999_999, "Check the runs", null, 600 + grace);

    Assert.areEqual("500,500,500,9999999", [kept, last, last.replacedBy(next, 0), kept.replacedBy(next, 0)].map(t => t.dueAt).join(","));
  }

  @TestMethod
  public isNotHeldByASessionOpenedAfterItsLifetimeWhoseRunIsItsLast(): void {
    const reminder = SessionReminderTests.reminder(true, true, 900, "Check the runs", 400);

    Assert.areEqual("true,false", [500, 501].map(t => reminder.isHeldBy("s-1", t)).join(","));
    Assert.isNull(reminder.nextRun(0));
    Assert.isNull(SessionReminderTests.reminder(true, true, 500, "Check the runs", 400).nextRun(501));
    Assert.isNotNull(SessionReminderTests.reminder(true, true, 500, "Check the runs", 400).nextRun(500));
  }

  @TestMethod
  public leavesAMissedRunToASessionOpenedLaterForTwoMinutesOnly(): void {
    const minute = 60_000;

    Assert.areEqual("true,false,true,false", [
      SessionReminderTests.reminder(true).isAwaitedFrom("s-1", 600, 600 + 2 * minute - 1),
      SessionReminderTests.reminder(true).isAwaitedFrom("s-1", 600, 600 + 2 * minute),
      SessionReminderTests.reminder(true).isAwaitedFrom("s-1", 100, 30 * minute), SessionReminderTests.reminder(true).isAwaitedFrom("s-2", 100, 200)
    ].join(","));
  }

  @TestMethod
  public expiresWithItsFirstRunAfterItsLifetimeAndKeepsThatLifetimeInLaterReports(): void {
    const kept = SessionReminderTests.reminder(true, true, 500, "Check the runs", 400);
    const next = kept.replacedBy(SessionReminderTests.reminder(true, true, 501, "Check the runs", 9_000), 0);

    Assert.areEqual("false,true,false", [kept, next, SessionReminderTests.reminder(true, true, 9_999)].map(t => t.isExpired).join(","));
    Assert.areEqual(400, next.reminder.lifetime);
  }

  @TestMethod
  public movesOnlyARepeatingOneToItsNextRun(): void {
    const next = SessionReminderTests.reminder(true).missed().nextRun(new Date(2026, 11, 22, 8).getTime());

    Assert.areEqual(JSON.stringify([new Date(2026, 11, 23, 7).getTime(), false]), JSON.stringify([next?.dueAt, next?.isMissed]));
    Assert.isNull(SessionReminderTests.reminder(false).nextRun(0));
    Assert.areEqual(new Date(2026, 11, 24, 7).getTime(),
      SessionReminderTests.reminder(true, true, new Date(2026, 11, 23, 7).getTime()).nextRun(new Date(2026, 11, 23, 6, 59).getTime())?.dueAt);
  }

  private static reminder(repeats: boolean = false, isRestored: boolean = true, dueAt: number = 500, prompt: string = "Check the runs",
    lifetime: number | null = null, reportedAt: number = 300): SessionReminder {
    return new SessionReminder("r-1", "c-1", null, "fake", "s-1", "m-1", "m-1", 0, 1, 100, reportedAt,
      new TurnReminder("c0ffee01", "0 7 * * *", repeats, prompt, isRestored, dueAt, lifetime));
  }
}
