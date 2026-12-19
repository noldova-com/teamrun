/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { PlanUsageService } from "@noldova/teamrun.core";
import { ManualTimer } from "@noldova/teamrun.core/testing";
import { type PlanUsage, PlanWindow, PlanWindowName } from "@noldova/teamrun.protocol";
import { AntigravityLimitResets } from "@noldova/teamrun.providers";

const hour = 3_600_000;
const day = 24 * hour;

@TestClass
export class AntigravityLimitResetsTests {
  @TestMethod
  public async givesTheReplyAndTheStatusOneResetForEveryNoticeAndEveryStateOfBothWindows(): Promise<void> {
    const checked: string[] = [];
    for (const notice of [null, 0, hour, 3 * hour, 8 * day])
      for (const fiveHour of ["room", "missing", -hour, 2 * hour] as const)
        for (const weekly of ["room", "missing", -hour, 2 * day] as const) {
          const name = `notice ${notice}, five-hour ${fiveHour}, weekly ${weekly}`;
          const timer = new ManualTimer();
          using service = new PlanUsageService({ publish: () => undefined }, timer);
          const now = timer.now();
          const resets = new AntigravityLimitResets();
          const other = AntigravityLimitResetsTests.windowOf(PlanWindowName.FiveHour, 4 * hour, now, "3p");
          const read = [AntigravityLimitResetsTests.windowOf(PlanWindowName.FiveHour, fiveHour, now, "gemini"),
            AntigravityLimitResetsTests.windowOf(PlanWindowName.Weekly, weekly, now, "gemini"), other];
          const known = [notice, fiveHour, weekly].filter(t => Object.isNumber(t)).filter(t => t === notice || t > 0);
          const expected = known.length === 0 ? null : now + Math.max(...known);

          const shown = resets.stop("acc-1", "gemini", read, Object.isNull(notice) ? null : now + notice, now);
          service.record("antigravity", "acc-1", shown, "2026-12-19T10:00:00.000Z");

          const until = Object.isNull(expected) ? null : new Date(expected).toISOString();
          Assert.areEqual(String(until), String(AntigravityLimitResets.latestOf(shown, "gemini")), name);
          Assert.areEqual(JSON.stringify(other.toJson()), JSON.stringify(shown.find(t => t.pool === "3p")?.toJson()), name);
          Assert.areEqual(expected === now ? "false null" : `true ${until}`, AntigravityLimitResetsTests.statusOf(service), name);
          if (!Object.isNull(notice) && notice > 0 && [fiveHour, weekly].some(t => t !== "room")) {
            service.record("antigravity", "acc-1", resets.settle("acc-1", read, now), "2026-12-19T10:00:01.000Z");
            Assert.areEqual(`true ${until}`, AntigravityLimitResetsTests.statusOf(service), `${name}, read again`);
          }
          if (!Object.isNull(expected) && expected > now) {
            await AntigravityLimitResetsTests.advanceAsync(timer, expected - 1);
            Assert.areEqual(`true ${until}`, AntigravityLimitResetsTests.statusOf(service), `${name}, just before`);
            await AntigravityLimitResetsTests.advanceAsync(timer, expected);
            Assert.areEqual("false null", AntigravityLimitResetsTests.statusOf(service), `${name}, just after`);
          }
          checked.push(name);
        }

    Assert.areEqual(80, new Set(checked).size);
  }

  @TestMethod
  public keepsEachAccountsAndEachPoolsNoticeToItself(): void {
    const resets = new AntigravityLimitResets();
    const now = 1_000_000;
    const read = ["gemini", "3p"].map(t => AntigravityLimitResetsTests.windowOf(PlanWindowName.FiveHour, hour, now, t));
    resets.stop("acc-1", "gemini", read, now + 3 * hour, now);
    const hoursOf = (windows: readonly PlanWindow[]): string => windows.map(t => (Date.parse(t.resetsAt ?? "") - now) / hour).join();

    Assert.areEqual("3,1", hoursOf(resets.settle("acc-1", read, now)));
    Assert.areEqual("1,1", hoursOf(resets.settle("acc-2", read, now)));
    Assert.areEqual("1,1", hoursOf(resets.settle(null, read, now)));
    const later = [AntigravityLimitResetsTests.windowOf(PlanWindowName.FiveHour, 4 * hour, now, "gemini")];
    Assert.areEqual("4", hoursOf(resets.settle("acc-1", later, now + 3 * hour + 1)));
  }

  @TestMethod
  public findsRoomOnlyWhereEveryWindowOfThePoolIsReadAndHasSome(): void {
    const resets = new AntigravityLimitResets();
    const window = (name: PlanWindowName, percent: number, pool: string = "gemini"): PlanWindow =>
      new PlanWindow(name, percent, null, null, null, false, null, pool);
    const { FiveHour, Weekly } = PlanWindowName;

    Assert.isTrue(resets.hasRoom([window(FiveHour, 20), window(Weekly, 99)], "gemini"));
    for (const windows of [[], [window(FiveHour, 20)], [window(Weekly, 20)], [window(FiveHour, 100), window(Weekly, 20)],
      [window(FiveHour, 20), window(Weekly, 100)], [window(FiveHour, 20, "3p"), window(Weekly, 20, "3p")], [window(FiveHour, 20), window(Weekly, 20, "3p")]])
      Assert.isFalse(resets.hasRoom(windows, "gemini"), JSON.stringify(windows));
  }

  private static windowOf(name: PlanWindowName, state: "room" | "missing" | number, now: number, pool: string): PlanWindow {
    const resetsAt = Object.isNumber(state) ? new Date(now + state).toISOString() : null;
    return new PlanWindow(name, state === "room" ? 20 : 100, resetsAt, null, null, false, null, pool);
  }

  private static statusOf(service: PlanUsageService): string {
    const usage: PlanUsage | undefined = service.list().find(t => t.pool === "gemini");
    return `${usage?.usedUp} ${usage?.usedUpUntil}`;
  }

  private static async advanceAsync(timer: ManualTimer, until: number): Promise<void> {
    while (timer.now() < until) {
      timer.advance(Math.min(until - timer.now(), hour));
      await new Promise<void>(resolve => setImmediate(resolve));
    }
  }
}
