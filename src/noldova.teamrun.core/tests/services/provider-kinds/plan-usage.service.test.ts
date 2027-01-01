/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { AccountLimits, LimitedAccount, PlanUsageService, Resources } from "@noldova/teamrun.core";
import { EventName, PlanUsage, PlanUsageParams, PlanWindow, PlanWindowName, UsageReset, UsageResets } from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";

@TestClass
export class PlanUsageServiceTests {
  private static readonly now: number = Date.parse("2026-11-02T10:00:00.000Z");
  private static readonly hour: number = 3_600_000;

  @TestMethod
  public async holdsAProviderUsedUpUntilTheLatestResetOfItsUsedUpWindowsAndNotOneWhoseResetHasPassed(): Promise<void> {
    await using host = await PlanUsageServiceTests.hostAtNowAsync();
    const waiting = host.timer.pending;

    const two = host.planUsage.record("codex", "acc-1", [new PlanWindow(PlanWindowName.FiveHour, 100, PlanUsageServiceTests.at(1)),
      new PlanWindow(PlanWindowName.Weekly, 99.6, PlanUsageServiceTests.at(72)), new PlanWindow(PlanWindowName.MonthlyCompletions, 40, PlanUsageServiceTests.at(400))],
    "2026-11-02T10:00:00.000Z");
    const left = host.planUsage.record("claude", "acc-2", [new PlanWindow(PlanWindowName.FiveHour, 98, PlanUsageServiceTests.at(1))], "2026-11-02T10:00:00.000Z");
    const passed = host.planUsage.record("grok", "acc-3", [new PlanWindow(PlanWindowName.FiveHour, 100, PlanUsageServiceTests.at(-1))], "2026-11-02T10:00:00.000Z");
    const unknown = host.planUsage.record("copilot", "acc-4", [new PlanWindow(PlanWindowName.FiveHour, 100, PlanUsageServiceTests.at(1)),
      new PlanWindow(PlanWindowName.MonthlyPremiumRequests, null, null, 300, 300)], "2026-11-02T10:00:00.000Z");

    Assert.areEqual(`true ${PlanUsageServiceTests.at(72)}`, `${two.usedUp} ${two.usedUpUntil}`);
    Assert.areEqual("false null;false null;true null", [left, passed, unknown].map(t => `${t.usedUp} ${t.usedUpUntil}`).join(";"));
    Assert.areEqual(JSON.stringify(unknown.toJson()), JSON.stringify(host.listener.events.at(-1)?.payload));
    Assert.areEqual(waiting + 1, host.timer.pending);
  }

  @TestMethod
  public async keepsAPlanUsePerLimitPoolSoOneIsUsedUpWhileAnotherHasRoom(): Promise<void> {
    await using host = await PlanUsageServiceTests.hostAtNowAsync();

    const first = host.planUsage.record("antigravity", "acc-1", [PlanUsageServiceTests.poolWindow(100, "gemini"), PlanUsageServiceTests.poolWindow(10, "3p")],
      "2026-11-02T10:00:00.000Z", "Google AI Pro");
    host.planUsage.record("antigravity", "acc-1", [PlanUsageServiceTests.poolWindow(20, "3p")], "2026-11-02T10:01:00.000Z");

    Assert.areEqual("gemini true", `${first.pool} ${first.usedUp}`);
    Assert.areEqual("gemini 100 true Google AI Pro;3p 20 false Google AI Pro",
      host.planUsage.list().map(t => `${t.pool} ${t.windows[0]?.usedPercent} ${t.usedUp} ${t.plan}`).join(";"));
    host.timer.advance(PlanUsageServiceTests.hour);
    await PlanUsageServiceTests.settled();
    Assert.areEqual("false,false", host.planUsage.list().map(t => t.usedUp).join(","));
  }

  @TestMethod
  public async forgetsALimitOfTheWholeAccountThatWasWrittenJustBeforeTheAccountWasForgotten(): Promise<void> {
    await using host = await PlanUsageServiceTests.hostAtNowAsync();
    const limits = await PlanUsageServiceTests.keptAsync(host);
    const [left, other] = [new LimitedAccount("acc-1", null), new LimitedAccount("acc-2", null)];
    await limits.recordAsync(other, "2026-11-02T10:00:00.000Z", null);
    const written = limits.recordAsync(left, "2026-11-02T10:00:00.000Z", null);

    host.planUsage.forgetAccount("codex", "acc-1");
    await written;
    await host.planUsage.whenKeptAsync();

    const now = host.timer.now();
    Assert.areEqual("false,true", [await limits.isOutAsync(left, now, null), await limits.isOutAsync(other, now, null)].join());
  }

  @TestMethod
  @TestData("account")
  @TestData("plan")
  public async keepsTheNewAccountsLimitWhileAnEarlierWriteIsStillWaiting(left: string): Promise<void> {
    await using host = await PlanUsageServiceTests.hostAtNowAsync();
    const limits = await PlanUsageServiceTests.keptAsync(host);
    const account = new LimitedAccount("acc-1", null);
    const recordAsync = limits.recordAsync.bind(limits);
    const held = Promise.withResolvers<void>();
    limits.recordAsync = (...write) => held.promise.then(() => recordAsync(...write));
    host.planUsage.record("codex", "acc-1", [], "2026-11-02T09:00:00.000Z", "pro");
    host.planUsage.stop("gemini", "acc-2", "neon", PlanUsageServiceTests.at(1));

    if (left === "account")
      host.planUsage.forgetAccount("codex", "acc-1");
    else
      host.planUsage.record("codex", "acc-1", [], "2026-11-02T10:00:00.000Z", "plus");
    host.planUsage.stop("codex", "acc-1", null, null);
    held.resolve();
    await host.planUsage.whenKeptAsync();

    Assert.isTrue(await limits.isOutAsync(account, host.timer.now(), null));
  }

  @TestMethod
  public async forgetsEveryUseAndStopOfAProvidersOldAccountAndSaysSo(): Promise<void> {
    await using host = await PlanUsageServiceTests.hostAtNowAsync();
    const limits = await PlanUsageServiceTests.keptAsync(host);
    const waiting = host.timer.pending;
    host.planUsage.record("codex", "acc-1", [PlanUsageServiceTests.poolWindow(100, null)], "2026-11-02T10:00:00.000Z", "pro");
    host.planUsage.record("codex", "acc-1", [PlanUsageServiceTests.poolWindow(100, "gemini"), PlanUsageServiceTests.poolWindow(20, "3p")],
      "2026-11-02T10:00:00.000Z");
    host.planUsage.record("codex", "acc-2", [PlanUsageServiceTests.poolWindow(100, "gemini")], "2026-11-02T10:00:00.000Z");
    host.planUsage.record("grok", "acc-1", [PlanUsageServiceTests.poolWindow(30, null)], "2026-11-02T10:00:00.000Z");
    const before = host.planUsage.accountOf("acc-1");

    host.planUsage.forgetAccount("codex", "acc-1");
    await host.planUsage.whenKeptAsync();

    Assert.areEqual("codex acc-2 gemini,grok acc-1 null", host.planUsage.list().map(t => `${t.kind} ${t.providerId} ${t.pool}`).join());
    Assert.areEqual("acc-2/gemini", [...(await limits.listStopsAsync()).keys()].map(t => t.key).join());
    Assert.areEqual(waiting + 1, host.timer.pending);
    const last = host.listener.events.at(-1);
    Assert.areEqual(EventName.PlanUsageCleared, last?.name);
    Assert.areEqual(JSON.stringify(new PlanUsageParams("codex", "acc-1").toJson()), JSON.stringify(last?.payload));
    Assert.areNotEqual(before, host.planUsage.accountOf("acc-1"));
    Assert.areEqual("0,0", [host.planUsage.accountOf("acc-2"), host.planUsage.accountOf(null)].join());
  }

  @TestMethod
  @TestData("plus", "2026-11-02T10:00:02.000Z", 1, false, "3p")
  @TestData("pro", "2026-11-02T10:00:02.000Z", 0, true, "gemini,3p")
  @TestData(null, "2026-11-02T10:00:02.000Z", 0, true, "gemini,3p")
  @TestData("plus", "2026-11-02T09:59:59.000Z", 0, true, "gemini,3p")
  public async forgetsTheLimitsOfAPlanOnceALaterReadNamesAnotherOne(plan: string | null, readAt: string, cleared: number, isOut: boolean,
    pools: string): Promise<void> {
    await using host = await PlanUsageServiceTests.hostAtNowAsync();
    const limits = await PlanUsageServiceTests.keptAsync(host);
    host.planUsage.record("codex", "acc-1", [PlanUsageServiceTests.poolWindow(100, "gemini")], "2026-11-02T10:00:00.000Z", "pro");
    await limits.recordAsync(new LimitedAccount("acc-1"), "2026-11-02T10:00:00.000Z", PlanUsageServiceTests.at(1));
    const before = host.planUsage.accountOf("acc-1");

    host.planUsage.record("codex", "acc-1", [PlanUsageServiceTests.poolWindow(10, "3p")], readAt, plan);
    await host.planUsage.whenKeptAsync();

    Assert.areEqual(cleared, host.listener.count(EventName.PlanUsageCleared));
    Assert.areEqual(cleared, host.planUsage.accountOf("acc-1") - before);
    Assert.areEqual(isOut, await limits.isOutAsync(new LimitedAccount("acc-1"), host.timer.now(), null));
    Assert.areEqual(pools, host.planUsage.list().map(t => t.pool).join());
  }

  @TestMethod
  public async letsTheStateGoAtTheResetWithNoNewReportAndPublishesIt(): Promise<void> {
    await using host = await PlanUsageServiceTests.hostAtNowAsync();
    const windows = [new PlanWindow(PlanWindowName.FiveHour, 100, PlanUsageServiceTests.at(2))];
    const waiting = host.timer.pending;
    host.planUsage.record("codex", "acc-1", windows, "2026-11-02T10:00:00.000Z", "pro");

    host.timer.advance(2 * PlanUsageServiceTests.hour - 1);
    await PlanUsageServiceTests.settled();
    const before = PlanUsageServiceTests.usageOf(host.planUsage);
    host.timer.advance(1);
    await PlanUsageServiceTests.settled();
    const after = PlanUsageServiceTests.usageOf(host.planUsage);

    Assert.isTrue(before.usedUp);
    Assert.areEqual("false null pro 100", `${after.usedUp} ${after.usedUpUntil} ${after.plan} ${after.windows[0]?.usedPercent}`);
    Assert.areEqual(2, host.listener.count(EventName.PlanUsageUpdated));
    Assert.areEqual(JSON.stringify(after.toJson()), JSON.stringify(host.listener.events.at(-1)?.payload));
    Assert.areEqual(waiting + 1, host.timer.pending);
    Assert.areEqual(waiting + 1, host.timer.pendingWithin(Resources.passedResetReadWaits.at(0) ?? 0));
  }

  @TestMethod
  public async waitsInShortPartsForAResetFarAwayAndChecksTheClockAfterEach(): Promise<void> {
    await using host = await PlanUsageServiceTests.hostAtNowAsync();
    const reset = 30 * 24 * PlanUsageServiceTests.hour;
    const begun = host.timer.begun;
    host.planUsage.record("copilot", "acc-1", [new PlanWindow(PlanWindowName.MonthlyPremiumRequests, 100, new Date(PlanUsageServiceTests.now + reset).toISOString())],
      "2026-11-02T10:00:00.000Z");

    host.timer.advance(Resources.usedUpCheckInterval);
    await PlanUsageServiceTests.settled();
    const partway = PlanUsageServiceTests.usageOf(host.planUsage).usedUp;
    host.timer.advance(reset - Resources.usedUpCheckInterval);
    await PlanUsageServiceTests.settled();

    Assert.isTrue(partway);
    Assert.areEqual(begun + 3, host.timer.begun);
    Assert.isFalse(PlanUsageServiceTests.usageOf(host.planUsage).usedUp);
  }

  @TestMethod
  public async letsTheStateGoWithinOneCheckWhenTheClockJumpsPastTheResetDuringAWait(): Promise<void> {
    await using host = await PlanUsageServiceTests.hostAtNowAsync();
    host.planUsage.record("codex", "acc-1", [new PlanWindow(PlanWindowName.FiveHour, 100, PlanUsageServiceTests.at(5))], "2026-11-02T10:00:00.000Z");

    host.timer.jump(23 * PlanUsageServiceTests.hour);
    await PlanUsageServiceTests.settled();
    const jumped = PlanUsageServiceTests.usageOf(host.planUsage).usedUp;
    host.timer.advance(Resources.usedUpCheckInterval - 1);
    await PlanUsageServiceTests.settled();
    const before = PlanUsageServiceTests.usageOf(host.planUsage).usedUp;
    host.timer.advance(1);
    await PlanUsageServiceTests.settled();

    Assert.areEqual("true true", `${jumped} ${before}`);
    Assert.isFalse(PlanUsageServiceTests.usageOf(host.planUsage).usedUp);
  }

  @TestMethod
  public async letsTheStateGoAtANewerReportWithUsageLeftAndStopsWaitingForTheOldReset(): Promise<void> {
    await using host = await PlanUsageServiceTests.hostAtNowAsync();
    const waiting = host.timer.pending;
    host.planUsage.record("codex", "acc-1", [new PlanWindow(PlanWindowName.FiveHour, 100, PlanUsageServiceTests.at(2))], "2026-11-02T10:00:00.000Z");
    const unknown = host.planUsage.record("codex", "acc-2", [new PlanWindow(PlanWindowName.FiveHour, 100, null)], "2026-11-02T10:00:00.000Z");

    const older = host.planUsage.record("codex", "acc-1", [new PlanWindow(PlanWindowName.FiveHour, 10, PlanUsageServiceTests.at(2))], "2026-11-02T09:00:00.000Z");
    const newer = host.planUsage.record("codex", "acc-1", [new PlanWindow(PlanWindowName.FiveHour, 20, PlanUsageServiceTests.at(5))], "2026-11-02T10:00:01.000Z");
    const again = host.planUsage.record("codex", "acc-2", [new PlanWindow(PlanWindowName.FiveHour, 5, PlanUsageServiceTests.at(5))], "2026-11-02T10:00:01.000Z");
    const pending = host.timer.pending;
    host.timer.advance(3 * PlanUsageServiceTests.hour);
    await PlanUsageServiceTests.settled();

    Assert.areEqual("true,true,false,false", [unknown.usedUp, older.usedUp, newer.usedUp, again.usedUp].join());
    Assert.areEqual(waiting, pending);
    Assert.areEqual(4, host.listener.count(EventName.PlanUsageUpdated));
  }

  @TestMethod
  public async stopsWaitingForEveryResetWhenDisposed(): Promise<void> {
    await using host = await PlanUsageServiceTests.hostAtNowAsync();
    host.planUsage.record("codex", "acc-1", [new PlanWindow(PlanWindowName.FiveHour, 100, PlanUsageServiceTests.at(2))], "2026-11-02T10:00:00.000Z");
    host.planUsage.record("claude", "acc-2", [new PlanWindow(PlanWindowName.FiveHour, 100, PlanUsageServiceTests.at(3))], "2026-11-02T10:00:00.000Z");

    const waiting = host.timer.pending;
    host.planUsage[Symbol.dispose]();

    Assert.areEqual(2, waiting - host.timer.pending);
    Assert.isTrue(host.planUsage.list().every(t => t.usedUp));
  }

  @TestMethod
  public async keepsTheLatestUseOfEachProviderAndPublishesEachChange(): Promise<void> {
    await using host = await CoreHost.createAsync();

    host.planUsage.record("codex", null, [new PlanWindow(PlanWindowName.Weekly, 10, null)], "2026-10-22T08:00:00.000Z");
    host.planUsage.record("codex", "acc-1", [], "2026-10-22T08:00:00.000Z");
    const latest = host.planUsage.record("codex", null, [new PlanWindow(PlanWindowName.Weekly, 20, "2026-10-26T00:00:00.000Z")], "2026-10-22T08:00:01.000Z");

    Assert.areEqual("codex/-/20;codex/acc-1/", host.planUsage.list().map(t => `${t.kind}/${t.providerId ?? "-"}/${t.windows.map(w => w.usedPercent).join()}`).join(";"));
    Assert.areEqual("2026-10-22T08:00:01.000Z", latest.readAt);
    Assert.areEqual(3, host.listener.count(EventName.PlanUsageUpdated));
    Assert.areEqual(JSON.stringify(latest.toJson()), JSON.stringify(host.listener.events.at(-1)?.payload));
  }

  @TestMethod
  public async keepsThePlanAReadNamedUntilAnotherNamesOneAndNoneForAProviderWhoseReadsNameNone(): Promise<void> {
    await using host = await CoreHost.createAsync();

    const named = host.planUsage.record("copilot", "acc-1", [], "2026-10-22T08:00:00.000Z", "free");
    const kept = host.planUsage.record("copilot", "acc-1", [new PlanWindow(PlanWindowName.Quota, 100, null)], "2026-10-22T08:00:01.000Z");
    const renamed = host.planUsage.record("copilot", "acc-1", [], "2026-10-22T08:00:02.000Z", "pro");
    const none = host.planUsage.record("codex", "acc-2", [new PlanWindow(PlanWindowName.Weekly, 10, null)], "2026-10-22T08:00:00.000Z");

    Assert.areEqual("free,free,pro,null", [named.plan, kept.plan, renamed.plan, String(none.plan)].join());
    Assert.areEqual("Quota", kept.windows.map(t => t.name).join());
    Assert.areEqual("pro", host.listener.events.filter(t => t.name === EventName.PlanUsageUpdated).map(t => PlanUsage.fromJson(t.payload).plan).at(-2));
  }

  @TestMethod
  public async clearsThePlanWhenAPlanReadNamesNoneAndKeepsItThroughAReadThatDoesNotReadThePlan(): Promise<void> {
    await using host = await CoreHost.createAsync();

    host.planUsage.record("copilot", "acc-1", [], "2026-10-22T08:00:00.000Z", "pro");
    const kept = host.planUsage.record("copilot", "acc-1", [new PlanWindow(PlanWindowName.Quota, 10, null)], "2026-10-22T08:00:01.000Z");
    const cleared = host.planUsage.record("copilot", "acc-1", [], "2026-10-22T08:00:02.000Z", null);

    Assert.areEqual("pro,null", [kept.plan, String(cleared.plan)].join());
    Assert.areEqual(3, host.listener.count(EventName.PlanUsageUpdated));
  }

  @TestMethod
  public async keepsTheResetsAPlanReadNamedThroughAReplysReportAndDropsThemWhenAPlanReadNamesNone(): Promise<void> {
    await using host = await PlanUsageServiceTests.hostAtNowAsync();
    const resets = new UsageResets(1, [new UsageReset("r1", null)]);

    const read = host.planUsage.record("codex", "acc-1", [new PlanWindow(PlanWindowName.FiveHour, 100, PlanUsageServiceTests.at(1))], "2026-11-02T10:00:00.000Z", null, resets);
    const replied = host.planUsage.record("codex", "acc-1", [new PlanWindow(PlanWindowName.FiveHour, 100, PlanUsageServiceTests.at(1))], "2026-11-02T10:00:01.000Z");
    host.timer.advance(PlanUsageServiceTests.hour);
    await PlanUsageServiceTests.settled();
    const released = host.planUsage.list();
    const dropped = host.planUsage.record("codex", "acc-1", [], "2026-11-02T11:00:01.000Z", null, null);
    await host.planUsage.forgetLimitAsync("acc-1");

    Assert.areEqual("1,1,1", [read, replied, ...released].map(t => t.resets?.available).join(","));
    Assert.areEqual("true,false", [replied, ...released].map(t => t.usedUp).join(","));
    Assert.isNull(dropped.resets);
  }

  @TestMethod
  public async takesTheWindowsFromTheLatestReadAndThePlanFromTheLatestReadThatNamesItWhenTheyAnswerOutOfOrder(): Promise<void> {
    await using host = await CoreHost.createAsync();

    const reply = host.planUsage.record("copilot", "acc-1", [new PlanWindow(PlanWindowName.Quota, 40, null)], "2026-10-22T08:00:02.000Z");
    const slow = host.planUsage.record("copilot", "acc-1", [new PlanWindow(PlanWindowName.Quota, 10, null)], "2026-10-22T08:00:01.000Z", "pro");
    const older = host.planUsage.record("copilot", "acc-1", [new PlanWindow(PlanWindowName.Quota, 5, null)], "2026-10-22T08:00:00.000Z", "free");

    Assert.areEqual("Quota 40 2026-10-22T08:00:02.000Z pro", `${slow.windows.map(t => `${t.name} ${t.usedPercent}`).join()} ${slow.readAt} ${slow.plan}`);
    Assert.isNull(reply.plan);
    Assert.isTrue(older === slow);
    Assert.areEqual(2, host.listener.count(EventName.PlanUsageUpdated));
    Assert.areEqual(JSON.stringify(slow.toJson()), JSON.stringify(host.listener.events.at(-1)?.payload));
  }

  @TestMethod
  public async keepsTheLaterReadWhenAnOlderReadAnswersLast(): Promise<void> {
    await using host = await CoreHost.createAsync();

    const later = host.planUsage.record("grok", "acc-1", [new PlanWindow(PlanWindowName.FiveHour, 82, null)], "2026-10-22T08:00:02.000Z");
    const older = host.planUsage.record("grok", "acc-1", [new PlanWindow(PlanWindowName.FiveHour, 79, null)], "2026-10-22T08:00:01.000Z");
    const same = host.planUsage.record("grok", "acc-1", [new PlanWindow(PlanWindowName.FiveHour, 83, null)], "2026-10-22T08:00:02.000Z");

    Assert.isTrue(later === older);
    Assert.areEqual("83", host.planUsage.list().map(t => t.windows.map(w => w.usedPercent).join()).join(";"));
    Assert.areEqual(JSON.stringify(same.toJson()), JSON.stringify(host.planUsage.list()[0]?.toJson()));
    Assert.areEqual(2, host.listener.count(EventName.PlanUsageUpdated));
  }

  @TestMethod
  @TestData(99, 99, "1 true,1 true,- false")
  @TestData(99, 98, "1 true,- false,- false")
  @TestData(60, 99, "1 true,1 true,- false")
  @TestData(99, 100, "1 true,1 true,- false")
  public async showsAWholeAccountUsedUpOnceItRefusedUntilALaterReadShowsLessUseOrItResets(before: number, after: number, states: string): Promise<void> {
    await using host = await PlanUsageServiceTests.hostAtNowAsync();
    const limits = await PlanUsageServiceTests.keptAsync(host);
    const account = new LimitedAccount("acc-1");
    host.planUsage.record("claude", "acc-1", PlanUsageServiceTests.windows(before, 40), PlanUsageServiceTests.at(-1));
    await limits.recordAsync(account, PlanUsageServiceTests.at(0), PlanUsageServiceTests.at(1));

    host.planUsage.stop("claude", "acc-1", null, PlanUsageServiceTests.at(1));
    const seen = [PlanUsageServiceTests.stateOf(host.planUsage)];
    host.planUsage.record("claude", "acc-1", PlanUsageServiceTests.windows(before - 1, 40), PlanUsageServiceTests.at(-0.5));
    Assert.areEqual(seen[0], PlanUsageServiceTests.stateOf(host.planUsage));
    host.planUsage.record("claude", "acc-1", PlanUsageServiceTests.windows(after, 40), PlanUsageServiceTests.at(0.1));
    seen.push(PlanUsageServiceTests.stateOf(host.planUsage));
    await host.planUsage.whenKeptAsync();
    const isOut = await limits.isOutAsync(account, host.timer.now(), null);
    host.timer.advance(PlanUsageServiceTests.hour);
    await PlanUsageServiceTests.settled();
    seen.push(PlanUsageServiceTests.stateOf(host.planUsage));

    Assert.areEqual(states, seen.join());
    Assert.areEqual(states.startsWith("1 true,1 true"), isOut);
  }

  @TestMethod
  @TestData(95, 40, "1 true", "40,1 true")
  @TestData(40, 95, "72 true", "95,72 true")
  @TestData(40, 60, "- true", "60,- false")
  public async takesAResetTheProviderDidNotNameFromTheFullestWindowOrEndsAtTheNextRead(fiveHour: number, weekly: number, refused: string, later: string)
    : Promise<void> {
    await using host = await PlanUsageServiceTests.hostAtNowAsync();
    host.planUsage.record("codex", "acc-1", PlanUsageServiceTests.windows(fiveHour, weekly), PlanUsageServiceTests.at(-1));

    host.planUsage.stop("codex", "acc-1", null, null);
    const shown = PlanUsageServiceTests.stateOf(host.planUsage);
    host.planUsage.record("codex", "acc-1", PlanUsageServiceTests.windows(fiveHour, weekly), PlanUsageServiceTests.at(0.1));

    Assert.areEqual(refused, shown);
    Assert.areEqual(later, `${weekly},${PlanUsageServiceTests.stateOf(host.planUsage)}`);
  }

  @TestMethod
  public async learnsAnUnnamedResetFromTheNextReadAndCountsRequestsAndPassedResetsToo(): Promise<void> {
    await using host = await PlanUsageServiceTests.hostAtNowAsync();
    const requests = (used: number, allowance: number, reset: string | null): readonly PlanWindow[] =>
      [new PlanWindow(PlanWindowName.MonthlyPremiumRequests, null, reset, used, allowance),
        new PlanWindow(PlanWindowName.MonthlyChatRequests, null, null, 0, 0), new PlanWindow(PlanWindowName.MonthlyCompletions, null, null, null, null, true)];
    host.planUsage.record("copilot", "acc-1", requests(285, 300, PlanUsageServiceTests.at(-1)), PlanUsageServiceTests.at(-2));

    host.planUsage.stop("copilot", "acc-1", null, null);
    const seen = [PlanUsageServiceTests.stateOf(host.planUsage)];
    host.planUsage.record("copilot", "acc-1", requests(297, 300, PlanUsageServiceTests.at(48)), PlanUsageServiceTests.at(0.1));
    seen.push(PlanUsageServiceTests.stateOf(host.planUsage));
    host.planUsage.record("copilot", "acc-1", [], PlanUsageServiceTests.at(0.2));
    seen.push(PlanUsageServiceTests.stateOf(host.planUsage));
    host.planUsage.record("copilot", "acc-1", requests(3, 300, PlanUsageServiceTests.at(48)), PlanUsageServiceTests.at(0.3));
    seen.push(PlanUsageServiceTests.stateOf(host.planUsage));

    Assert.areEqual("- true,48 true,48 true,- false", seen.join());
  }

  @TestMethod
  @TestData(99, 100, 1, "72 true,72 true", "1h: 72 true")
  @TestData(100, 99, 72, "72 true,72 true", "1h: 72 true")
  @TestData(100, 40, 1, "1 true,1 true", "1h: - false")
  public async namesTheLaterResetOfARefusalAndOfAFullWindowAndKeepsTheOneLeft(fiveHour: number, weekly: number, reset: number, states: string, after: string)
    : Promise<void> {
    await using host = await PlanUsageServiceTests.hostAtNowAsync();
    host.planUsage.record("claude", "acc-1", PlanUsageServiceTests.windows(fiveHour, weekly), PlanUsageServiceTests.at(-1));

    host.planUsage.stop("claude", "acc-1", null, PlanUsageServiceTests.at(reset));
    const seen = [PlanUsageServiceTests.stateOf(host.planUsage)];
    host.planUsage.record("claude", "acc-1", PlanUsageServiceTests.windows(fiveHour, weekly), PlanUsageServiceTests.at(0.1));
    seen.push(PlanUsageServiceTests.stateOf(host.planUsage));
    host.timer.advance(PlanUsageServiceTests.hour);
    await PlanUsageServiceTests.settled();

    Assert.areEqual(states, seen.join());
    Assert.areEqual(after, `1h: ${PlanUsageServiceTests.stateOf(host.planUsage)}`);
  }

  @TestMethod
  public async keepsAFullWindowUsedUpWhereTheRefusalNamedNoReset(): Promise<void> {
    await using host = await PlanUsageServiceTests.hostAtNowAsync();

    host.planUsage.stop("claude", "acc-1", null, null);
    const refused = PlanUsageServiceTests.stateOf(host.planUsage);
    host.planUsage.record("claude", "acc-1", [new PlanWindow(PlanWindowName.FiveHour, 100, null)], PlanUsageServiceTests.at(0.1));
    const full = PlanUsageServiceTests.stateOf(host.planUsage);
    host.planUsage.stop("claude", "acc-1", null, PlanUsageServiceTests.at(-1));

    Assert.areEqual("- true,- true,- true", [refused, full, PlanUsageServiceTests.stateOf(host.planUsage)].join());
  }

  @TestMethod
  public async keepsTheLaterResetOfTwoRefusalsAndShowsNoneOnceTheFirstPassedWhileTheWaitIsLate(): Promise<void> {
    await using host = await PlanUsageServiceTests.hostAtNowAsync();

    host.planUsage.stop("claude", "acc-1", null, PlanUsageServiceTests.at(2));
    host.planUsage.stop("claude", "acc-1", null, PlanUsageServiceTests.at(1));
    const both = PlanUsageServiceTests.stateOf(host.planUsage);
    host.timer.jump(3 * PlanUsageServiceTests.hour);
    const passed = PlanUsageServiceTests.stateOf(host.planUsage);
    host.planUsage.stop("claude", "acc-1", null, PlanUsageServiceTests.at(4));
    host.timer.jump(2 * PlanUsageServiceTests.hour);
    host.planUsage.stop("claude", "acc-1", null, PlanUsageServiceTests.at(6));
    const again = PlanUsageServiceTests.stateOf(host.planUsage);
    host.timer.jump(2 * PlanUsageServiceTests.hour);
    host.planUsage.record("claude", "acc-1", PlanUsageServiceTests.windows(99, 40), PlanUsageServiceTests.at(7));

    Assert.areEqual("2 true,- false,6 true,- false", [both, passed, again, PlanUsageServiceTests.stateOf(host.planUsage)].join());
  }

  @TestMethod
  @TestData(99, "1 true")
  @TestData(3, "- false")
  public async showsAnAccountUsedUpAgainAfterARestartUntilTheFirstReadWithRoom(percent: number, state: string): Promise<void> {
    await using host = await PlanUsageServiceTests.hostAtNowAsync();
    const provider = await host.createProviderAsync("fake", "Work");
    const limits = new AccountLimits(host.context);
    await limits.recordAsync(new LimitedAccount(provider.id), PlanUsageServiceTests.at(-1), PlanUsageServiceTests.at(1));

    await host.planUsage.restoreAsync(limits, [provider]);
    const restored = PlanUsageServiceTests.stateOf(host.planUsage);
    host.planUsage.record("fake", provider.id, PlanUsageServiceTests.windows(percent, 100), PlanUsageServiceTests.at(-2));
    host.planUsage.record("fake", provider.id, PlanUsageServiceTests.windows(percent, 40), PlanUsageServiceTests.at(0.1));
    await host.planUsage.whenKeptAsync();

    Assert.areEqual("1 true", restored);
    Assert.areEqual(state, PlanUsageServiceTests.stateOf(host.planUsage));
    Assert.areEqual(state.endsWith("true"), (await limits.listStopsAsync()).size === 1);
  }

  @TestMethod
  public async holdsALimitNoWindowResetsWithUntilItsReset(): Promise<void> {
    await using host = await PlanUsageServiceTests.hostAtNowAsync();
    host.planUsage.record("claude", "acc-1", PlanUsageServiceTests.windows(50, 40), PlanUsageServiceTests.at(-1));

    host.planUsage.stop("claude", "acc-1", null, PlanUsageServiceTests.at(30));
    host.planUsage.record("claude", "acc-1", PlanUsageServiceTests.windows(10, 20), PlanUsageServiceTests.at(0.1));

    Assert.areEqual("30 true", PlanUsageServiceTests.stateOf(host.planUsage));
  }

  @TestMethod
  public async dropsARefusalOnceAnExtraResetOrAnotherAccountTakesItAwayAndLeavesTheOthers(): Promise<void> {
    await using host = await PlanUsageServiceTests.hostAtNowAsync();
    for (const id of ["acc-1", "acc-2", "acc-3"])
      host.planUsage.stop("codex", id, null, PlanUsageServiceTests.at(1));
    host.planUsage.record("codex", "acc-4", PlanUsageServiceTests.windows(10, 20), PlanUsageServiceTests.at(0));

    await host.planUsage.forgetLimitAsync("acc-1");
    await host.planUsage.forgetLimitAsync("acc-4");
    host.planUsage.forgetAccount("codex", "acc-2");
    host.planUsage.record("codex", "acc-2", PlanUsageServiceTests.windows(99, 20), PlanUsageServiceTests.at(0.1));

    Assert.areEqual("acc-1 false,acc-3 true,acc-4 false,acc-2 false", host.planUsage.list().map(t => `${t.providerId} ${t.usedUp}`).join());
  }

  @TestMethod
  public async keepsAResetLearnedFromALaterReadThroughARestartAndLetsItGoOnceItPasses(): Promise<void> {
    await using host = await PlanUsageServiceTests.hostAtNowAsync();
    const provider = await host.createProviderAsync("fake", "Work");
    const limits = await PlanUsageServiceTests.keptAsync(host);
    host.planUsage.stop("fake", provider.id, null, null);
    host.planUsage.record("fake", provider.id, PlanUsageServiceTests.windows(95, 40), PlanUsageServiceTests.at(0.1));
    await host.planUsage.whenKeptAsync();

    using restarted = new PlanUsageService(host.events, host.timer);
    await restarted.restoreAsync(limits, [provider]);
    const states = [PlanUsageServiceTests.stateOf(restarted), await limits.isOutAsync(new LimitedAccount(provider.id), host.timer.now(), null)];
    host.timer.jump(PlanUsageServiceTests.hour);
    states.push(PlanUsageServiceTests.stateOf(restarted), await limits.isOutAsync(new LimitedAccount(provider.id), host.timer.now(), null));

    Assert.areEqual("1 true,true,- false,false", states.join());
  }

  @TestMethod
  public async keepsTheLaterOfTwoRefusalsResetsThroughARestartAfterTheEarlierOnePassed(): Promise<void> {
    await using host = await PlanUsageServiceTests.hostAtNowAsync();
    const provider = await host.createProviderAsync("fake", "Work");
    const limits = await PlanUsageServiceTests.keptAsync(host);
    host.planUsage.stop("fake", provider.id, null, PlanUsageServiceTests.at(2));
    host.planUsage.stop("fake", provider.id, null, PlanUsageServiceTests.at(1));
    await host.planUsage.whenKeptAsync();
    host.timer.jump(1.5 * PlanUsageServiceTests.hour);

    using restarted = new PlanUsageService(host.events, host.timer);
    await restarted.restoreAsync(limits, [provider]);

    Assert.areEqual("2 true,2 true", [PlanUsageServiceTests.stateOf(host.planUsage), PlanUsageServiceTests.stateOf(restarted)].join());
    Assert.isTrue(await limits.isOutAsync(new LimitedAccount(provider.id), host.timer.now(), null));
  }

  @TestMethod
  @TestData(99, 99, false, "1 true")
  @TestData(99, 99, true, "1 true")
  @TestData(99, 98, false, "- false")
  @TestData(99, 98, true, "- false")
  @TestData(60, 60, false, "1 true")
  @TestData(60, 60, true, "1 true")
  @TestData(60, 59, false, "- false")
  @TestData(60, 59, true, "- false")
  public async comparesTheRefusedWindowWithItsLastUseThroughAReadWithoutItAndARestart(before: number, after: number, restarts: boolean, state: string)
    : Promise<void> {
    await using host = await PlanUsageServiceTests.hostAtNowAsync();
    const provider = await host.createProviderAsync("fake", "Work");
    const limits = await PlanUsageServiceTests.keptAsync(host);
    host.planUsage.record("fake", provider.id, PlanUsageServiceTests.windows(before, 40), PlanUsageServiceTests.at(-1));
    host.planUsage.stop("fake", provider.id, null, PlanUsageServiceTests.at(1));
    host.planUsage.record("fake", provider.id, [new PlanWindow(PlanWindowName.Weekly, 40, PlanUsageServiceTests.at(72))], PlanUsageServiceTests.at(0.1));
    const partial = PlanUsageServiceTests.stateOf(host.planUsage);
    await host.planUsage.whenKeptAsync();
    using restarted = new PlanUsageService(host.events, host.timer);
    await restarted.restoreAsync(limits, [provider]);
    const service = restarts ? restarted : host.planUsage;

    service.record("fake", provider.id, PlanUsageServiceTests.windows(after, 40), PlanUsageServiceTests.at(0.2));
    await service.whenKeptAsync();

    Assert.areEqual(["1 true", state].join(), [partial, PlanUsageServiceTests.stateOf(service)].join());
    Assert.areEqual(state.endsWith("true"), await limits.isOutAsync(new LimitedAccount(provider.id), host.timer.now(), null));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async reportsTheRefusedWindowWithItsLastUseThroughAReadWithoutItAndARestart(restarts: boolean): Promise<void> {
    await using host = await PlanUsageServiceTests.hostAtNowAsync();
    const provider = await host.createProviderAsync("fake", "Work");
    const limits = await PlanUsageServiceTests.keptAsync(host);
    const week = new PlanWindow(PlanWindowName.Weekly, 40, PlanUsageServiceTests.at(72));
    host.planUsage.record("fake", provider.id, PlanUsageServiceTests.windows(99, 40), PlanUsageServiceTests.at(-1));
    host.planUsage.stop("fake", provider.id, null, PlanUsageServiceTests.at(1));
    await host.planUsage.whenKeptAsync();
    using restarted = new PlanUsageService(host.events, host.timer);
    await restarted.restoreAsync(limits, [provider]);
    const service = restarts ? restarted : host.planUsage;
    if (!restarts)
      service.record("fake", provider.id, [week], PlanUsageServiceTests.at(0.1));

    const reported = PlanUsage.fromJson(PlanUsageServiceTests.usageOf(service).toJson());
    const full = new PlanWindow(PlanWindowName.Weekly, 100, PlanUsageServiceTests.at(72));
    const later = service.record("fake", provider.id, [full], PlanUsageServiceTests.at(0.2));

    Assert.areEqual(restarts ? "" : "Weekly 40", reported.windows.map(t => `${t.name} ${t.percent}`).join());
    Assert.areEqual(`FiveHour 99 ${PlanUsageServiceTests.at(1)}`,
      [reported.stoppedWindow?.name, reported.stoppedWindow?.percent, reported.stoppedWindow?.resetsAt].join(" "));
    Assert.areEqual("Weekly 72 true", `${later.stoppedWindow?.name} ${PlanUsageServiceTests.stateOf(service)}`);
  }

  @TestMethod
  @TestData("read")
  @TestData("restart")
  public async triesALimitItCouldNotForgetAgainAtTheNextReadAndBeforeARestart(next: string): Promise<void> {
    await using host = await PlanUsageServiceTests.hostAtNowAsync();
    const provider = await host.createProviderAsync("fake", "Work");
    const [limits, account] = [await PlanUsageServiceTests.keptAsync(host), new LimitedAccount(provider.id)];
    const forgetAsync = limits.forgetAsync.bind(limits);
    const failed = Promise.withResolvers<void>();
    host.planUsage.record("fake", provider.id, PlanUsageServiceTests.windows(99, 40), PlanUsageServiceTests.at(-1));
    host.planUsage.stop("fake", provider.id, null, PlanUsageServiceTests.at(1));
    await host.planUsage.whenKeptAsync();
    limits.forgetAsync = async () => {
      failed.resolve();
      throw new Error("The database is locked.");
    };

    host.planUsage.record("fake", provider.id, PlanUsageServiceTests.windows(20, 40), PlanUsageServiceTests.at(0.1));
    await failed.promise;
    await PlanUsageServiceTests.settled();
    const before = await limits.isOutAsync(account, host.timer.now(), null);
    limits.forgetAsync = forgetAsync;
    if (next === "read") {
      const forgotten = Promise.withResolvers<void>();
      limits.forgetAsync = async t => {
        await forgetAsync(t);
        forgotten.resolve();
      };
      host.planUsage.record("fake", provider.id, PlanUsageServiceTests.windows(20, 40), PlanUsageServiceTests.at(0.2));
      await forgotten.promise;
    }
    else
      await host.planUsage.whenKeptAsync();
    using restarted = new PlanUsageService(host.events, host.timer);
    await restarted.restoreAsync(limits, [provider]);

    Assert.areEqual("true,false,0", [before, await limits.isOutAsync(account, host.timer.now(), null), restarted.list().length].join());
    Assert.areEqual(1, host.log.lines.filter(t => t === Resources.formatLimitNotSaved(provider.id, "Error")).length);
  }

  @TestMethod
  public async keepsANewerRefusalOverAnOlderOneItCouldNotForget(): Promise<void> {
    await using host = await PlanUsageServiceTests.hostAtNowAsync();
    const provider = await host.createProviderAsync("fake", "Work");
    const [limits, account] = [await PlanUsageServiceTests.keptAsync(host), new LimitedAccount(provider.id)];
    const forgetAsync = limits.forgetAsync.bind(limits);
    host.planUsage.record("fake", provider.id, PlanUsageServiceTests.windows(99, 40), PlanUsageServiceTests.at(-1));
    host.planUsage.stop("fake", provider.id, null, PlanUsageServiceTests.at(1));
    limits.forgetAsync = () => Promise.reject(new Error("The database is locked."));
    host.planUsage.record("fake", provider.id, PlanUsageServiceTests.windows(20, 40), PlanUsageServiceTests.at(0.1));
    await host.planUsage.whenKeptAsync();
    limits.forgetAsync = forgetAsync;

    host.planUsage.stop("fake", provider.id, null, PlanUsageServiceTests.at(72));
    await host.planUsage.whenKeptAsync();
    host.planUsage.record("fake", provider.id, PlanUsageServiceTests.windows(20, 40), PlanUsageServiceTests.at(0.2));
    await host.planUsage.whenKeptAsync();

    Assert.areEqual(PlanUsageServiceTests.at(72), await limits.resetOfAsync(account));
    Assert.isTrue(await limits.isOutAsync(account, host.timer.now(), null));
  }

  private static windows(fiveHour: number, weekly: number): readonly PlanWindow[] {
    return [new PlanWindow(PlanWindowName.FiveHour, fiveHour, PlanUsageServiceTests.at(1)),
      new PlanWindow(PlanWindowName.Weekly, weekly, PlanUsageServiceTests.at(72))];
  }

  private static stateOf(service: PlanUsageService): string {
    const usage = PlanUsageServiceTests.usageOf(service);
    const hours = Object.isNull(usage.usedUpUntil) ? "-" : (Date.parse(usage.usedUpUntil) - PlanUsageServiceTests.now) / PlanUsageServiceTests.hour;
    return `${hours} ${usage.usedUp}`;
  }

  private static async keptAsync(host: CoreHost): Promise<AccountLimits> {
    const limits = new AccountLimits(host.context);
    await host.planUsage.restoreAsync(limits, []);
    return limits;
  }

  private static usageOf(service: PlanUsageService): PlanUsage {
    const [usage] = service.list();
    Assert.isDefined(usage);
    return usage;
  }

  private static async hostAtNowAsync(): Promise<CoreHost> {
    const host = await CoreHost.createAsync();
    host.timer.advance(PlanUsageServiceTests.now);
    return host;
  }

  private static poolWindow(percent: number, pool: string | null): PlanWindow {
    return new PlanWindow(PlanWindowName.FiveHour, percent, PlanUsageServiceTests.at(1), null, null, false, null, pool);
  }

  private static at(hours: number): string {
    return new Date(PlanUsageServiceTests.now + hours * PlanUsageServiceTests.hour).toISOString();
  }

  private static async settled(): Promise<void> {
    await new Promise(resolve => setImmediate(resolve));
  }
}
