/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { PlanUsageService, Resources } from "@noldova/teamrun.core";
import { ManualTimer } from "@noldova/teamrun.core/testing";
import { type PlanUsage, PlanWindow, PlanWindowName } from "@noldova/teamrun.protocol";

const hour = 3_600_000;

@TestClass
export class UsageRenewalsTests {
  @TestMethod
  public async readsOnlyTheAskedAccountsWhoseResetHasPassedAndSharesOneReadAmongThoseWhoChooseAtOnce(): Promise<void> {
    const timer = new ManualTimer();
    using service = new PlanUsageService({ publish: () => undefined }, timer);
    const asked: string[] = [];
    const gate = Promise.withResolvers<void>();
    for (const [id, reset] of [["passed", 1], ["coming", 5], ["other", 1]] as const)
      UsageRenewalsTests.record(service, id, 40, reset, 0);
    UsageRenewalsTests.record(service, null, 40, 1, 0);
    service.readWith(async (_, providerId) => {
      asked.push(String(providerId));
      await gate.promise;
      return UsageRenewalsTests.record(service, providerId, 0, 7, 2);
    });
    timer.advance(2 * hour);

    const choices = [service.renewAsync(["passed", "coming"]), service.renewAsync(["passed", "coming"])];
    gate.resolve();
    const waited = await Promise.all(choices);

    Assert.areEqual("passed", asked.join());
    Assert.areEqual("true,true", waited.join());
    Assert.isFalse(await service.renewAsync(["passed", "coming"]));
    Assert.areEqual(0, timer.pending);
  }

  @TestMethod
  public async waitsForAReadOnlySoLongAndNoLongerWhereItStillRuns(): Promise<void> {
    const timer = new ManualTimer();
    using service = new PlanUsageService({ publish: () => undefined }, timer);
    let asked = 0;
    UsageRenewalsTests.record(service, "work", 40, 1, 0);
    service.readWith(() => {
      asked++;
      return new Promise(() => undefined);
    });
    timer.advance(2 * hour);

    const choice = service.renewAsync(["work"]);
    const before = timer.pendingWithin(Resources.passedResetReadWait - 1);
    timer.advance(Resources.passedResetReadWait);

    Assert.isTrue(await choice);
    Assert.areEqual(0, before);
    Assert.isFalse(await service.renewAsync(["work"]));
    Assert.areEqual(1, asked);
  }

  @TestMethod
  public async asksAnAccountThatCantBeReadAgainOnlyAfterAWhile(): Promise<void> {
    const timer = new ManualTimer();
    using service = new PlanUsageService({ publish: () => undefined }, timer);
    let asked = 0;
    UsageRenewalsTests.record(service, "work", 40, 1, 0);
    timer.advance(2 * hour);
    const unread = await service.renewAsync(["work"]);
    service.readWith(() => {
      asked++;
      return Promise.reject(new Error("no answer"));
    });
    timer.advance(Resources.passedResetReadInterval);

    const first = await service.renewAsync(["work"]);
    timer.advance(Resources.passedResetReadInterval - 1);
    const early = await service.renewAsync(["work"]);
    timer.advance(1);
    const late = await service.renewAsync(["work"]);

    Assert.areEqual("false,true,false,true", [unread, first, early, late].join());
    Assert.areEqual(2, asked);
  }

  @TestMethod
  public async readsAUsedUpAccountSoonAfterItsResetAndAgainUntilTheReadShowsTheNewWindow(): Promise<void> {
    const timer = new ManualTimer();
    using service = new PlanUsageService({ publish: () => undefined }, timer);
    const reads: number[] = [];
    UsageRenewalsTests.record(service, "work", 100, 1, 0);
    service.readWith((_, providerId) => {
      reads.push(timer.now() - hour);
      const [percent, reset] = reads.length === 2 ? [100, 1] : [0, 6];
      return Promise.resolve(reads.length === 1 ? null : UsageRenewalsTests.record(service, providerId, percent, reset, 1));
    });

    timer.advance(hour);
    await UsageRenewalsTests.settled();
    Assert.areEqual(false, service.list()[0]?.usedUp);
    Assert.areEqual(100, service.list()[0]?.windows[0]?.usedPercent);
    for (const wait of Resources.passedResetReadWaits) {
      await UsageRenewalsTests.settled();
      timer.advance(wait);
    }
    await UsageRenewalsTests.settled();

    const [first = 0, second = 0, third = 0] = Resources.passedResetReadWaits;
    Assert.areEqual([first, first + second, first + second + third].join(), reads.join());
    Assert.areEqual("0 false", `${service.list()[0]?.windows[0]?.usedPercent} ${service.list()[0]?.usedUp}`);
  }

  @TestMethod
  public async readsAJustResetAccountBeforeAChoiceAlsoWhereNoPassedWindowIsLeftToShowIt(): Promise<void> {
    const timer = new ManualTimer();
    using service = new PlanUsageService({ publish: () => undefined }, timer);
    let asked = 0;
    service.record("fake", "work", [new PlanWindow(PlanWindowName.Weekly, 100, new Date(hour).toISOString(), null, null, false, null, "gemini")],
      new Date(0).toISOString());
    service.readWith(() => {
      asked++;
      return Promise.resolve(null);
    });
    timer.advance(hour);

    Assert.areEqual(0, service.list()[0]?.windows.length);
    Assert.isTrue(await service.renewAsync(["work"]));
    Assert.areEqual(1, asked);
  }

  @TestMethod
  public async readsNothingMoreOnceItIsDisposed(): Promise<void> {
    const timer = new ManualTimer();
    const service = new PlanUsageService({ publish: () => undefined }, timer);
    UsageRenewalsTests.record(service, "work", 100, 1, 0);
    service.readWith(() => Promise.resolve(null));
    timer.advance(hour);
    await UsageRenewalsTests.settled();
    const waiting = timer.pending;

    service[Symbol.dispose]();

    Assert.areEqual("1,0", [waiting, timer.pending].join());
  }

  private static record(service: PlanUsageService, providerId: string | null, percent: number, resetHour: number, readHour: number): PlanUsage {
    return service.record("fake", providerId, [new PlanWindow(PlanWindowName.FiveHour, percent, new Date(resetHour * hour).toISOString())],
      new Date(readHour * hour).toISOString());
  }

  private static async settled(): Promise<void> {
    await new Promise(resolve => setImmediate(resolve));
  }
}
