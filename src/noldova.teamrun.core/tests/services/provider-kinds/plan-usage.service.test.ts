/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { AccountLimits, LimitedAccount, Resources } from "@noldova/teamrun.core";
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
    await recordAsync(account, "2026-11-02T10:00:00.000Z", null);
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
    const before = PlanUsageServiceTests.usageOf(host);
    host.timer.advance(1);
    await PlanUsageServiceTests.settled();
    const after = PlanUsageServiceTests.usageOf(host);

    Assert.isTrue(before.usedUp);
    Assert.areEqual("false null pro 100", `${after.usedUp} ${after.usedUpUntil} ${after.plan} ${after.windows[0]?.usedPercent}`);
    Assert.areEqual(2, host.listener.count(EventName.PlanUsageUpdated));
    Assert.areEqual(JSON.stringify(after.toJson()), JSON.stringify(host.listener.events.at(-1)?.payload));
    Assert.areEqual(waiting, host.timer.pending);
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
    const partway = PlanUsageServiceTests.usageOf(host).usedUp;
    host.timer.advance(reset - Resources.usedUpCheckInterval);
    await PlanUsageServiceTests.settled();

    Assert.isTrue(partway);
    Assert.areEqual(begun + 2, host.timer.begun);
    Assert.isFalse(PlanUsageServiceTests.usageOf(host).usedUp);
  }

  @TestMethod
  public async letsTheStateGoWithinOneCheckWhenTheClockJumpsPastTheResetDuringAWait(): Promise<void> {
    await using host = await PlanUsageServiceTests.hostAtNowAsync();
    host.planUsage.record("codex", "acc-1", [new PlanWindow(PlanWindowName.FiveHour, 100, PlanUsageServiceTests.at(5))], "2026-11-02T10:00:00.000Z");

    host.timer.jump(23 * PlanUsageServiceTests.hour);
    await PlanUsageServiceTests.settled();
    const jumped = PlanUsageServiceTests.usageOf(host).usedUp;
    host.timer.advance(Resources.usedUpCheckInterval - 1);
    await PlanUsageServiceTests.settled();
    const before = PlanUsageServiceTests.usageOf(host).usedUp;
    host.timer.advance(1);
    await PlanUsageServiceTests.settled();

    Assert.areEqual("true true", `${jumped} ${before}`);
    Assert.isFalse(PlanUsageServiceTests.usageOf(host).usedUp);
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

  private static async keptAsync(host: CoreHost): Promise<AccountLimits> {
    const limits = new AccountLimits(host.context);
    await host.planUsage.restoreAsync(limits, []);
    return limits;
  }

  private static usageOf(host: CoreHost): PlanUsage {
    const [usage] = host.planUsage.list();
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
