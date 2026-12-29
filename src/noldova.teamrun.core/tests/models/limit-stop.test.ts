/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { AccountLimits, LimitedAccount, PlanUsageService, SustainRouter } from "@noldova/teamrun.core";
import { ManualTimer } from "@noldova/teamrun.core/testing";
import { type PlanUsage, PlanWindow, PlanWindowName, type Provider, TeammateFallback } from "@noldova/teamrun.protocol";

import { CoreHost } from "../fixtures/core-host.fixture.js";

const hour = 3_600_000;
const day = 24 * hour;
const { FiveHour, Weekly } = PlanWindowName;

type Window = readonly [PlanWindowName, number | "room" | "unnamed", string?];
interface IReading {
  readonly windows: readonly Window[] | null;
  readonly clears?: true;
  readonly moves?: number;
  readonly starts?: number | null;
}

@TestClass
export class LimitStopTests {
  private static readonly readings: Readonly<Record<string, IReading>> = {
    "both with room": { windows: [[FiveHour, "room"], [Weekly, "room"]], clears: true },
    "only the five-hour one, with room": { windows: [[FiveHour, "room"]] },
    "only the weekly one, with room": { windows: [[Weekly, "room"]] },
    "only the five-hour one, used up": { windows: [[FiveHour, hour]], starts: hour },
    "only the weekly one, used up": { windows: [[Weekly, 2 * day]], starts: 2 * day },
    "one without its reset": { windows: [[FiveHour, "unnamed"], [Weekly, 2 * day]], starts: null },
    "the five-hour one used up": { windows: [[FiveHour, hour], [Weekly, "room"]], moves: hour, starts: hour },
    "both used up": { windows: [[FiveHour, hour], [Weekly, 2 * day]], moves: 2 * day, starts: 2 * day },
    "none": { windows: [] },
    "failed": { windows: null },
    "the other pool with room": { windows: [[FiveHour, "room", "3p"], [Weekly, "room", "3p"]] },
    "the other pool used up": { windows: [[FiveHour, 5 * hour, "3p"], [Weekly, "room", "3p"]] }
  };

  @TestMethod
  public async givesTheStatusSustainAndARestartOneStopAfterEveryTwoReadingsInARow(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const provider = await host.createProviderAsync("fake", "Work");
    const limits = new AccountLimits(host.context);
    const names = Object.keys(LimitStopTests.readings);
    let checked = 0;
    for (const reset of [3 * hour, null])
      for (const first of names)
        for (const second of names) {
          await LimitStopTests.followAsync(limits, provider, reset, [first, second]);
          checked++;
        }

    Assert.areEqual(2 * 12 * 12, checked);
  }

  @TestMethod
  public async keepsAStopThroughAReadThatBeganBeforeIt(): Promise<void> {
    const timer = new ManualTimer();
    using service = new PlanUsageService({ publish: () => undefined }, timer);
    timer.advance(hour);
    service.stop("fake", "work", "gemini", null);

    service.record("fake", "work", LimitStopTests.windowsOf([[FiveHour, "room"], [Weekly, "room"]], 0), new Date(hour).toISOString());

    Assert.areEqual("true null", LimitStopTests.statusOf(service));
    service.record("fake", "work", LimitStopTests.windowsOf([[FiveHour, "room"], [Weekly, "room"]], 0), new Date(hour + 1).toISOString());
    Assert.areEqual("false null", LimitStopTests.statusOf(service));
  }

  @TestMethod
  public async takesTheLaterResetOfTwoNoticesAndStopsNothingAtOneThatHasPassed(): Promise<void> {
    const timer = new ManualTimer();
    using service = new PlanUsageService({ publish: () => undefined }, timer);
    timer.advance(hour);
    const at = (hours: number): string => new Date(hours * hour).toISOString();
    const stopped = (resetsAt: string | null): string => {
      service.stop("fake", "work", "gemini", resetsAt);
      return LimitStopTests.statusOf(service);
    };

    Assert.areEqual("undefined undefined", stopped(at(1)));
    Assert.areEqual("true null", stopped(null));
    Assert.areEqual("true null", stopped(null));
    Assert.areEqual(`true ${at(4)}`, stopped(at(4)));
    Assert.areEqual(`true ${at(4)}`, stopped(at(2)));
    Assert.areEqual(`true ${at(4)}`, stopped(null));
    Assert.areEqual("gemini 0", service.list().map(t => `${t.pool} ${t.windows.length}`).join());
    timer.jump(6 * hour);
    Assert.areEqual("true null", stopped(null));
  }

  @TestMethod
  public async goesByTheReadAloneOnceAStopIsOver(): Promise<void> {
    const timer = new ManualTimer();
    using service = new PlanUsageService({ publish: () => undefined }, timer);
    service.stop("fake", "work", "gemini", new Date(hour).toISOString());
    timer.jump(2 * hour);

    service.record("fake", "work", LimitStopTests.windowsOf([[Weekly, 2 * day]], 0), new Date(2 * hour).toISOString());

    Assert.areEqual(`true ${new Date(2 * day).toISOString()}`, LimitStopTests.statusOf(service));
  }

  @TestMethod
  public async endsAStopAtItsResetAlsoWhereTheWaitForItIsLate(): Promise<void> {
    const timer = new ManualTimer();
    using service = new PlanUsageService({ publish: () => undefined }, timer);
    service.stop("fake", "work", "gemini", new Date(hour).toISOString());

    timer.jump(hour);

    Assert.areEqual("false null", LimitStopTests.statusOf(service));
  }

  @TestMethod
  public async showsTheStopsResetOnAUsedUpWindowOnlyWhereNoneNamesIt(): Promise<void> {
    const shown = (windows: readonly Window[], reset: number): string => {
      using service = new PlanUsageService({ publish: () => undefined }, new ManualTimer());
      service.record("fake", "work", LimitStopTests.windowsOf(windows, 0), new Date(0).toISOString());
      service.stop("fake", "work", "gemini", new Date(reset).toISOString());
      return service.list().flatMap(t => t.windows).map(t => Object.isNull(t.resetsAt) ? "-" : Date.parse(t.resetsAt) / hour).join();
    };

    Assert.areEqual("3,-", shown([[FiveHour, hour], [Weekly, "room"]], 3 * hour));
    Assert.areEqual("3,-", shown([[FiveHour, "unnamed"], [Weekly, "room"]], 3 * hour));
    Assert.areEqual("1,48", shown([[FiveHour, hour], [Weekly, 2 * day]], 3 * hour));
  }

  @TestMethod
  public async dropsAStopThatPassedOrWhoseProviderIsGoneAndTakesUpTheOthers(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const provider = await host.createProviderAsync("fake", "Work");
    const limits = new AccountLimits(host.context);
    const seenAt = new Date(0).toISOString();
    await limits.recordAsync(new LimitedAccount(provider.id, "gemini"), seenAt, null);
    await limits.recordAsync(new LimitedAccount(provider.id, "3p"), seenAt, seenAt);
    await limits.recordAsync(new LimitedAccount("gone", "gemini"), seenAt, null);
    await limits.recordAsync(new LimitedAccount(provider.id), seenAt, null);
    await limits.recordAsync(new LimitedAccount("spare"), seenAt, null);
    await limits.forgetAsync(new LimitedAccount("spare"));
    using service = new PlanUsageService({ publish: () => undefined }, new ManualTimer());

    await service.restoreAsync(limits, [provider]);

    Assert.areEqual("null true,gemini true", service.list().map(t => `${t.pool} ${t.usedUp}`).join());
    Assert.areEqual(`${provider.id},${provider.id}/gemini`, [...(await limits.listStopsAsync()).keys()].map(t => t.key).join());
    Assert.isTrue(await limits.isOutAsync(new LimitedAccount(provider.id), 0, null));
    Assert.isFalse(await limits.isOutAsync(new LimitedAccount("spare"), 0, null));
  }

  @TestMethod
  public async forgetsOneWholeAccountsLimitForSustainAndLeavesTheOthers(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const work = await host.createProviderAsync("fake", "Work");
    const spare = await host.createProviderAsync("fake", "Spare");
    const limits = new AccountLimits(host.context);
    const seenAt = new Date(0).toISOString();
    await limits.recordAsync(new LimitedAccount(work.id), seenAt, null);
    await limits.recordAsync(new LimitedAccount(spare.id), seenAt, null);
    using service = new PlanUsageService({ publish: () => undefined }, new ManualTimer());
    await service.restoreAsync(limits, [work, spare]);

    await service.forgetLimitAsync(work.id);

    Assert.isFalse(await limits.isOutAsync(new LimitedAccount(work.id), 0, null));
    Assert.isTrue(await limits.isOutAsync(new LimitedAccount(spare.id), 0, null));
    Assert.areEqual(spare.id, service.list().filter(t => t.usedUp).map(t => t.providerId).join());
  }

  @TestMethod
  public async keepsAStopInPlaceWhereItCannotBeWrittenAndOneOfTheDefaultSignInOnlyInMemory(): Promise<void> {
    const host = await CoreHost.createAsync();
    const limits = new AccountLimits(host.context);
    using service = new PlanUsageService({ publish: () => undefined }, new ManualTimer());
    await service.restoreAsync(limits, []);
    service.stop("fake", null, "gemini", null);
    await service.whenKeptAsync();
    const kept = (await limits.listStopsAsync()).size;
    await host[Symbol.asyncDispose]();

    service.stop("fake", "work", "gemini", null);
    await service.whenKeptAsync();

    Assert.areEqual(0, kept);
    Assert.areEqual("true,true", service.list().map(t => t.usedUp).join());
  }

  @TestMethod
  public async goesByThePoolsStopInSustainAlsoWhileTheKeptCopyIsBehind(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const provider = await host.createProviderAsync("fake", "Work");
    const limits = new AccountLimits(host.context);
    const timer = new ManualTimer();
    using service = new PlanUsageService({ publish: () => undefined }, timer);
    const router = new SustainRouter(limits, () => service.list(), () => Promise.resolve(true), timer, () => Promise.resolve("gemini"));
    const entry = new TeammateFallback(provider.id, "gemini-neon", "low");
    const statusAsync = async (): Promise<string> => `${await router.isEntryOutAsync(entry)} ${await router.resetOfAsync(entry)}`;
    const until = new Date(hour).toISOString();

    await limits.recordAsync(new LimitedAccount(provider.id, "gemini"), new Date(0).toISOString(), until);
    const free = await statusAsync();
    await limits.forgetAsync(new LimitedAccount(provider.id, "gemini"));
    service.stop("fake", provider.id, "gemini", until);

    Assert.areEqual(`false null,true ${until}`, [free, await statusAsync()].join());
  }

  private static async followAsync(limits: AccountLimits, provider: Provider, reset: number | null, names: readonly string[]): Promise<void> {
    const timer = new ManualTimer();
    using service = new PlanUsageService({ publish: () => undefined }, timer);
    await service.restoreAsync(limits, [provider]);
    const router = new SustainRouter(limits, () => service.list(), () => Promise.resolve(true), timer, () => Promise.resolve("gemini"));
    const entry = new TeammateFallback(provider.id, "gemini-neon", "low");
    const checkAsync = async (expected: number | null | undefined, name: string): Promise<void> => {
      const until = Object.isNullOrUndefined(expected) ? null : new Date(expected).toISOString();
      const status = `${!Object.isUndefined(expected)} ${until}`;
      Assert.areEqual(status, LimitStopTests.statusOf(service).replace("undefined undefined", "false null"), `${name}: status`);
      Assert.areEqual(status, `${await router.isEntryOutAsync(entry)} ${await router.resetOfAsync(entry)}`, `${name}: Sustain`);
      LimitStopTests.checkWindows(service, expected, name);
      await service.whenKeptAsync();
      using again = new PlanUsageService({ publish: () => undefined }, timer);
      await again.restoreAsync(limits, [provider]);
      Assert.areEqual(status, LimitStopTests.statusOf(again).replace("undefined undefined", "false null"), `${name}: after a restart`);
      LimitStopTests.checkWindows(again, expected, `${name}: after a restart`);
    };
    let expected: number | null | undefined = reset;
    let name = `reset ${reset}`;
    service.stop("fake", provider.id, "gemini", Object.isNull(reset) ? null : new Date(reset).toISOString());
    await checkAsync(expected, name);
    for (const next of names) {
      timer.advance(60_000);
      const now = timer.now();
      const reading = LimitStopTests.readings[next]!;
      name = `${name}, ${next}`;
      if (!Object.isNull(reading.windows))
        service.record("fake", provider.id, LimitStopTests.windowsOf(reading.windows, now), new Date(now).toISOString());
      if (Object.isUndefined(expected))
        expected = Object.isNumber(reading.starts) ? now + reading.starts : reading.starts;
      else if (reading.clears === true)
        expected = undefined;
      else if (!Object.isNull(expected) && !Object.isUndefined(reading.moves))
        expected = Math.max(expected, now + reading.moves);
      await checkAsync(expected, name);
    }
    if (Object.isNullOrUndefined(expected)) {
      await LimitStopTests.advanceAsync(timer, timer.now() + 3 * day);
      await checkAsync(expected, `${name}, three days later`);
    }
    else {
      await LimitStopTests.advanceAsync(timer, expected - 1);
      await checkAsync(expected, `${name}, just before its reset`);
      await LimitStopTests.advanceAsync(timer, expected);
      await checkAsync(undefined, `${name}, at its reset`);
    }
    await limits.forgetAsync(new LimitedAccount(provider.id, "gemini"));
    await limits.forgetAsync(new LimitedAccount(provider.id, "3p"));
  }

  private static windowsOf(windows: readonly Window[], now: number): readonly PlanWindow[] {
    return windows.map(([name, state, pool]) => new PlanWindow(name, state === "room" ? 20 : 100, Object.isNumber(state) ? new Date(now + state).toISOString() : null,
      null, null, false, null, pool ?? "gemini"));
  }

  private static checkWindows(service: PlanUsageService, expected: number | null | undefined, name: string): void {
    const resets = service.list().filter(t => t.pool === "gemini").flatMap(t => t.windows).filter(t => t.isUsedUp)
      .map(t => Object.isNull(t.resetsAt) ? null : Date.parse(t.resetsAt));
    if (Object.isUndefined(expected))
      Assert.areEqual(0, resets.length, `${name}: the used-up windows without a stop`);
    else if (Object.isNull(expected))
      Assert.isTrue(resets.every(t => Object.isNull(t)), `${name}: a window's reset where the stop's is unknown`);
    else if (resets.length > 0)
      Assert.areEqual(expected, Math.max(...resets.map(t => t ?? Number.POSITIVE_INFINITY)), `${name}: the used-up windows' last reset`);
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
