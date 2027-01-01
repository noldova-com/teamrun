/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { SqlQuery } from "@noldova/context.data.sql";
import { AccountLimits, ChatEngine, FullAccounts, Handover, InstructionsService, type ISecretWait, OutsideReplyState, OwnSummaryUnansweredException, PlanReading, Resources, SessionCarry, SignInCheck, TaskStart, TurnDetail, TurnOutcome, type TurnRequest, TurnResult, TurnStart, TurnWake, UsageLimit, type WakeTurn } from "@noldova/teamrun.core";
import { type JsonObject, JsonReader, type JsonValue } from "@noldova/context.json";
import { AbilityCell, AccountOrder, type Approval, ApprovalDecideParams, AuthStatus, ChatMemberModeParams, ContextUsage, type Chat, ChatIdParams, ChatMemberParams, ChatMemberSettings, ChatMemberSettingsParams, ChatPlanFirstParams, ChatRewindParams, DetailKind, EventName, Harness, InstructionEditParams, InstructionKey, Message, MessageAuthor, MessageDelivery, MessageDetail, MessageIdParams, MessageIdsParams, MessageListParams, MessageSendParams, MessageStatus, MethodName, ObservedSettings, PlanWindow,
  PlanWindowName, ProviderAbilities, ProviderAbility, ProviderContextWindows, ProviderEnabledParams, ProviderIdParams, ProviderIdentity, ProviderKind, Provenance, type Provider, ReplyAction, ReplyUsage, Request, RequestedSettings, SubAgent, SubAgentStatus, type Teammate, TeammateCreateParams, TeammateFallback, TeammateMoveToParams, TeammateUpdateParams, WaitingMessageAddParams, WrittenTime }
  from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { FakeProviderAdapter } from "../../fixtures/fake-provider-adapter.fixture.js";
import { ModeMarks } from "../../fixtures/mode-marks.fixture.js";

@TestClass
export class ReplySustainTests {
  private static readonly hour: number = 3_600_000;
  private static readonly compactReason: string = "it lists no compact command";
  private static readonly compactRefusal: string = Resources.formatCompactRefused("Fake provider", ReplySustainTests.compactReason);

  @TestMethod
  public async movesTheTurnAfterALimitToTheNextEntryAndStaysThereOnceTheLimitResets(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    host.adapter.limits.set(work.id, new UsageLimit(new Date(ReplySustainTests.hour).toISOString()));

    await ReplySustainTests.ask(host, chat, bob, "one");
    host.adapter.limits.delete(work.id);
    await ReplySustainTests.ask(host, chat, bob, "two");
    host.timer.jump(ReplySustainTests.hour + 1);
    await ReplySustainTests.ask(host, chat, bob, "three");
    await ReplySustainTests.ask(host, chat, bob, "four");

    const requests = host.adapter.requests;
    Assert.areEqual([work.id, spare.id, spare.id, spare.id, spare.id].join(","), requests.map(t => t.provider?.id).join(","));
    Assert.areEqual("model-b,fake-small,fake-small,fake-small,fake-small", requests.map(t => String(t.requested.model)).join(","));
    Assert.areEqual("null,null,session-2,session-2,session-2", requests.map(t => String(t.resumeNativeSessionId)).join(","));
    Assert.areEqual(Resources.formatSustainMoved("Work", "Spare", "Bob"), (await ReplySustainTests.notesAsync(host, chat)).join("|"));
  }

  @TestMethod
  public async showsAnAccountUsedUpAsSoonAsItRefusesAReplyBelowItsLimitAndAgainWithRoomOnceItResets(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, bob } = await ReplySustainTests.arrangeAsync(host, true);
    const reset = new Date(host.timer.now() + ReplySustainTests.hour).toISOString();
    const shown = (): string => host.planUsage.list().filter(t => t.providerId === work.id)
      .map(t => `${t.windows[0]?.usedPercent} ${t.usedUp} ${t.usedUpUntil}`).join();
    host.planUsage.record("fake", work.id, [new PlanWindow(PlanWindowName.Weekly, 99, reset)], new Date(host.timer.now()).toISOString());
    const before = shown();
    host.adapter.limits.set(work.id, new UsageLimit(reset));

    await ReplySustainTests.ask(host, chat, bob, "one");
    const refused = shown();
    host.timer.jump(ReplySustainTests.hour + 1);

    Assert.areEqual(["99 false null", `99 true ${reset}`, "99 false null"].join("|"), [before, refused, shown()].join("|"));
  }

  @TestMethod
  public async staysOnTheAccountItMovedToInEveryChatAndThroughARestart(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat: first, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    const second = await host.createChatAsync(await host.openProjectAsync("beta"));
    await ReplySustainTests.ask(host, second, bob, "zero");
    host.adapter.limits.set(work.id, new UsageLimit(new Date(ReplySustainTests.hour).toISOString()));
    await ReplySustainTests.ask(host, first, bob, "one");
    host.adapter.limits.delete(work.id);
    host.timer.jump(ReplySustainTests.hour + 1);
    await ReplySustainTests.ask(host, second, bob, "two");
    const kept = (await host.teammates.findAsync(bob.id))?.worksOn;
    await host.engine.shutdown();
    const engine = new ChatEngine(host.context, host.projects, host.chats, host.messages, host.approvals, host.providers, host.teammates, host.registry,
      host.events, null, undefined, null, undefined, host.tasks, null, null, null, null, null, null, undefined, undefined, host.timer);
    await engine.sendAsync(new MessageSendParams(first.id, "@Bob three", null, null, [], [bob.id]));
    await engine.waitForIdle();
    await engine.shutdown();

    Assert.areEqual([work.id, work.id, spare.id, spare.id, spare.id].join(","), host.adapter.requests.map(t => t.provider?.id).join(","));
    Assert.areEqual([spare.id, "fake-small", "low"].join(), [kept?.providerId, kept?.model, kept?.effort].join());
    Assert.areEqual(Resources.formatSustainFollowed("Spare", "Bob"), (await ReplySustainTests.notesAsync(host, second)).join("|"));
  }

  @TestMethod
  public async answersOnTheAccountThePersonChoosesAtTheNextTurnThoughTheOneInUseHasUsage(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    host.adapter.limits.set(work.id, new UsageLimit(new Date(ReplySustainTests.hour).toISOString()));
    await ReplySustainTests.ask(host, chat, bob, "one");
    host.adapter.limits.delete(work.id);
    host.timer.jump(ReplySustainTests.hour + 1);

    await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { providerId: work.id }, work.id));
    await ReplySustainTests.ask(host, chat, bob, "two");
    await ReplySustainTests.ask(host, chat, bob, "three");

    Assert.areEqual([work.id, spare.id, work.id, work.id].join(","), host.adapter.requests.map(t => t.provider?.id).join(","));
    Assert.areEqual([Resources.formatSustainMoved("Work", "Spare", "Bob"), Resources.formatSustainFollowed("Work", "Bob")].join("|"),
      (await ReplySustainTests.notesAsync(host, chat)).join("|"));
  }

  @TestMethod
  @TestData(false, "Bob goes on with Spare")
  @TestData(true, "Bob goes on with Work")
  public async keepsTheAccountOfItsOtherChatsApartFromOneChosenInAChatUntilThatChatGoesBackToTheTeammatesOwn(isBack: boolean, note: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    const third = await host.createProviderAsync("fake", "Third");
    const other = await host.createChatAsync(await host.openProjectAsync("beta"));
    await ReplySustainTests.ask(host, other, bob, "zero");
    host.adapter.limits.set(work.id, new UsageLimit(new Date(ReplySustainTests.hour).toISOString()));
    await ReplySustainTests.ask(host, chat, bob, "one");
    host.adapter.limits.delete(work.id);
    host.timer.jump(ReplySustainTests.hour + 1);
    await host.engine.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, bob.id, new ChatMemberSettings(null, null, null, third.id)));
    await ReplySustainTests.ask(host, chat, bob, "two");
    const chosen = (await host.teammates.findAsync(bob.id))?.worksOn?.providerId;
    if (isBack)
      await host.engine.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, bob.id, null));

    await ReplySustainTests.ask(host, other, bob, "three");
    await ReplySustainTests.ask(host, chat, bob, "four");

    const last = isBack ? [work.id, work.id] : [spare.id, third.id];
    Assert.areEqual(spare.id, chosen);
    Assert.areEqual([work.id, work.id, spare.id, third.id, ...last].join(","), host.adapter.requests.map(t => t.provider?.id).join(","));
    Assert.areEqual(isBack ? String.empty : note, (await ReplySustainTests.notesAsync(host, other)).join("|"));
  }

  @TestMethod
  public async comesBackFromAnotherKindAsSoonAsAnAccountOfItsOwnKindHasUsageAndSaysSo(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const other = ReplySustainTests.otherKind(host, ["accept", "look"], new ModeMarks(["accept"], ["look"]), null);
    ReplySustainTests.ownModes(host, ["edit", "read"], new ModeMarks(["edit"], ["read"]));
    const { chat, work, bob } = await ReplySustainTests.arrangeKindsAsync(host, "read");
    host.adapter.limits.set(work.id, new UsageLimit(new Date(ReplySustainTests.hour).toISOString()));
    await ReplySustainTests.ask(host, chat, bob, "one");
    host.adapter.limits.delete(work.id);
    await ReplySustainTests.ask(host, chat, bob, "two");
    const away = other.requests.length;
    host.timer.jump(ReplySustainTests.hour + 1);

    await ReplySustainTests.ask(host, chat, bob, "three");

    Assert.areEqual("2,2,2", [away, other.requests.length, host.adapter.requests.length].join(","));
    Assert.areEqual([Resources.formatSustainMoved("Fake provider · Work", "Fake provider · Spare", "Bob"),
      Resources.formatSustainReturned("Fake provider · Work", "Bob")].join("|"),
      (await ReplySustainTests.notesAsync(host, chat)).join("|"));
  }

  @TestMethod
  public async saysItsOwnAccountCanBeUsedAgainOnceThatIsTurnedOnAgain(): Promise<void> {
    await using host = await CoreHost.createAsync();
    ReplySustainTests.otherKind(host, ["accept", "look"], new ModeMarks(["accept"], ["look"]), null);
    ReplySustainTests.ownModes(host, ["edit", "read"], new ModeMarks(["edit"], ["read"]));
    const { chat, work, bob } = await ReplySustainTests.arrangeKindsAsync(host, "read");
    await ReplySustainTests.ask(host, chat, bob, "one");
    await host.providers.setEnabledAsync(new ProviderEnabledParams(work.id, false));
    await ReplySustainTests.ask(host, chat, bob, "two");
    await host.providers.setEnabledAsync(new ProviderEnabledParams(work.id, true));

    await ReplySustainTests.ask(host, chat, bob, "three");

    Assert.areEqual("Fake provider · Work is turned off, Bob goes on with Fake provider · Spare|Fake provider · Work can be used again, Bob goes back to it",
      (await ReplySustainTests.notesAsync(host, chat)).join("|"));
  }

  @TestMethod
  public async resumesTheSameSessionUnderTheOtherAccountOfTheSameProviderAndCarriesItBackOnceThatOneIsUsedUp(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    const carried: string[] = [];
    host.adapter.carrySession = (from, to, session): Promise<SessionCarry> => {
      carried.push(`${from?.id}>${to.id}|${session}`);
      return Promise.resolve(SessionCarry.Carried);
    };
    host.adapter.detailTexts = ["The work so far."];
    host.adapter.limits.set(work.id, new UsageLimit(new Date(ReplySustainTests.hour).toISOString()));

    await ReplySustainTests.ask(host, chat, bob, "one");
    host.adapter.limits.delete(work.id);
    await ReplySustainTests.ask(host, chat, bob, "two");
    host.timer.jump(ReplySustainTests.hour + 1);
    host.adapter.limits.set(spare.id, new UsageLimit(new Date(3 * ReplySustainTests.hour).toISOString()));
    await ReplySustainTests.ask(host, chat, bob, "three");

    const requests = host.adapter.requests;
    Assert.areEqual([work.id, spare.id, spare.id, spare.id, work.id].join(","), requests.map(t => t.provider?.id).join(","));
    Assert.areEqual("null,session-1,session-1,session-1,session-1", requests.map(t => String(t.resumeNativeSessionId)).join(","));
    Assert.areEqual(Resources.formatSustainContinued("The work so far."), requests[1]?.prompt);
    Assert.areEqual([`${work.id}>${spare.id}|session-1`, `${spare.id}>${work.id}|session-1`].join(","), carried.join(","));
    Assert.areEqual([Resources.formatSustainMoved("Work", "Spare", "Bob"),
      Resources.formatSustainMoved("Spare", "Work", "Bob")].join("|"), (await ReplySustainTests.notesAsync(host, chat)).join("|"));
    Assert.areEqual([Resources.sustainSessionKept, Resources.sustainSessionKept].join("|"),
      await ReplySustainTests.movedFieldAsync(host, chat, Resources.sustainSessionField));
    Assert.areEqual("Work|Spare", await ReplySustainTests.movedFieldAsync(host, chat, Resources.sustainFullField));
    Assert.areEqual([1, 3].map(t => new Date(t * ReplySustainTests.hour).toISOString()).join("|"),
      await ReplySustainTests.movedFieldAsync(host, chat, Resources.sustainResetsAtField));
    Assert.areEqual(work.id, (await host.chats.findMemberAsync(new ChatMemberParams(chat.id, bob.id)))?.sessionProviderId);
  }

  @TestMethod
  @TestData("other@example.com", "plus", ",Work")
  @TestData("dev@example.com", "pro", ",Work")
  @TestData("dev@example.com", "plus", "")
  public async goesOnWithItsOwnProviderBeforeTheResetOnlyOnceThatRunsOnAnotherAccountOrPlan(email: string, plan: string, last: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    await host.providers.checkAsync(new ProviderIdParams(work.id));
    host.adapter.limits.set(work.id, new UsageLimit(new Date(ReplySustainTests.hour).toISOString()));
    await ReplySustainTests.ask(host, chat, bob, "one");
    host.adapter.limits.delete(work.id);
    await ReplySustainTests.ask(host, chat, bob, "two");

    host.adapter.signInCheck = new SignInCheck(AuthStatus.LoggedIn, new ProviderIdentity(email, plan), "1.0.0", null);
    await host.providers.checkAsync(new ProviderIdParams(work.id));
    host.adapter.limits.set(spare.id, new UsageLimit(null));
    await ReplySustainTests.ask(host, chat, bob, "three");

    Assert.areEqual(`Work,Spare,Spare,Spare${last}`, host.adapter.requests.map(t => t.provider?.label).join(","));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async keepsNoLimitAReplyReportsOfAnAccountItsProviderLeftMeanwhile(isPooled: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const pooled = isPooled ? await ReplySustainTests.arrangePoolsAsync(host) : null;
    const plain = isPooled ? null : await ReplySustainTests.arrangeAsync(host, true);
    const chat = pooled?.chat ?? plain?.chat;
    const work = pooled?.work ?? plain?.work;
    const spare = pooled?.spare ?? plain?.spare;
    const teammate = pooled?.gemini ?? plain?.bob;
    Assert.isDefined(chat);
    Assert.isDefined(work);
    Assert.isDefined(spare);
    Assert.isDefined(teammate);
    await host.providers.checkAsync(new ProviderIdParams(work.id));
    const key = isPooled ? `${work.id}/gemini-neon` : work.id;
    const reset = new Date(host.timer.now() + ReplySustainTests.hour).toISOString();
    host.adapter.limits.set(key, new UsageLimit(reset));
    host.adapter.holdTurn = async () => {
      host.adapter.holdTurn = null;
      host.adapter.signInCheck = new SignInCheck(AuthStatus.LoggedIn, new ProviderIdentity("other@example.com", "plus"), "1.0.0", null);
      await host.providers.checkAsync(new ProviderIdParams(work.id));
      await host.adapter.lastListener?.onPlanUsageAsync([new PlanWindow(PlanWindowName.Weekly, 100, reset, null, null, false, null,
        isPooled ? "gemini" : null)], new Date().toISOString());
    };

    await ReplySustainTests.ask(host, chat, teammate, "one");
    host.adapter.limits.delete(key);
    const kept = host.planUsage.list().length;
    host.adapter.limits.set(isPooled ? `${spare.id}/claude-opus` : spare.id, new UsageLimit(null));
    await ReplySustainTests.ask(host, chat, teammate, "two");

    Assert.areEqual(0, kept);
    Assert.areEqual("Work", host.adapter.requests.at(-1)?.provider?.label);
  }

  @TestMethod
  @TestData("none", "Spare")
  @TestData("account", "Work")
  @TestData("plan", "Work")
  @TestData("less", "Work")
  public async keepsNoLimitOfAnAccountOrPlanLeftOrARefusalAReadEndedWhileTheLimitsProviderIsRead(left: string, next: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    await host.planUsage.restoreAsync(new AccountLimits(host.context), []);
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    await host.providers.checkAsync(new ProviderIdParams(work.id));
    const reset = new Date(host.timer.now() + ReplySustainTests.hour).toISOString();
    host.planUsage.record("fake", work.id, [new PlanWindow(PlanWindowName.FiveHour, 99, reset)], new Date(0).toISOString(), "pro");
    host.adapter.limits.set(work.id, new UsageLimit(reset));
    const findAsync = host.providers.findAsync.bind(host.providers);
    let isChanged = false;
    host.providers.findAsync = async (id, transaction) => {
      const found = await findAsync(id, transaction);
      if (isChanged || id !== work.id || !Object.isUndefined(transaction)
        || !(await host.messages.listAsync(new MessageListParams(chat.id, null))).some(t => ReplySustainTests.isAtLimit(t)))
        return found;
      isChanged = true;
      if (left === "account") {
        host.adapter.signInCheck = new SignInCheck(AuthStatus.LoggedIn, new ProviderIdentity("other@example.com", "plus"), "1.0.0", null);
        await host.providers.checkAsync(new ProviderIdParams(work.id));
      }
      else if (left === "plan")
        host.planUsage.record("fake", work.id, [], new Date().toISOString(), "plus");
      else if (left === "less")
        host.planUsage.record("fake", work.id, [new PlanWindow(PlanWindowName.FiveHour, 40, reset)], new Date().toISOString());
      return found;
    };

    await ReplySustainTests.ask(host, chat, bob, "one");
    await host.planUsage.whenKeptAsync();
    host.adapter.limits.delete(work.id);
    host.adapter.limits.set(spare.id, new UsageLimit(null));
    await ReplySustainTests.ask(host, chat, bob, "two");

    Assert.isTrue(isChanged);
    Assert.areEqual(next, host.adapter.requests.at(-1)?.provider?.label);
  }

  @TestMethod
  public async keepsNoLateReportOfAPlanAReadShowedLeftAndCountsThoseOfTheNewOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await host.planUsage.restoreAsync(new AccountLimits(host.context), []);
    const { chat, work, gemini } = await ReplySustainTests.arrangePoolsAsync(host);
    const key = `${work.id}/gemini-neon`;
    const reset = new Date(host.timer.now() + ReplySustainTests.hour).toISOString();
    const window = (percent: number, pool: string): PlanWindow => new PlanWindow(PlanWindowName.Weekly, percent, reset, null, null, false, null, pool);
    host.planUsage.record("fake", work.id, [window(90, "gemini")], new Date(0).toISOString(), "pro");
    host.adapter.limits.set(key, new UsageLimit(reset));
    host.adapter.holdTurn = async () => {
      host.adapter.holdTurn = null;
      host.planUsage.record("fake", work.id, [window(5, "gemini")], new Date().toISOString(), "plus");
      await host.adapter.lastListener?.onPlanUsageAsync([window(100, "3p")], new Date().toISOString());
    };

    await ReplySustainTests.ask(host, chat, gemini, "one");
    await host.planUsage.whenKeptAsync();
    const late = [...(await new AccountLimits(host.context).listStopsAsync()).keys()].map(t => t.key).join();
    const shown = host.planUsage.list().filter(t => t.providerId === work.id).map(t => `${t.pool} ${t.usedUp}`).join();
    const asked = host.adapter.requests.length;
    await ReplySustainTests.takeBackAsync(host, gemini);
    await ReplySustainTests.ask(host, chat, gemini, "two");
    await host.planUsage.whenKeptAsync();
    const fresh = [...(await new AccountLimits(host.context).listStopsAsync()).keys()].map(t => t.key).join();

    Assert.areEqual(JSON.stringify(["", "gemini false", work.id]), JSON.stringify([late, shown, host.adapter.requests[asked]?.provider?.id]));
    Assert.areEqual(`${work.id}/gemini`, fresh);
  }

  @TestMethod
  public async movesOnlyTheTeammatesWhoseModelSharesAUsedUpLimitAndLeavesThemThereOnceItResets(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, gemini, claude } = await ReplySustainTests.arrangePoolsAsync(host);
    const reset = new Date(host.timer.now() + ReplySustainTests.hour).toISOString();
    host.adapter.limits.set(`${work.id}/gemini-neon`, new UsageLimit(reset));

    await ReplySustainTests.ask(host, chat, gemini, "one");
    host.adapter.limits.clear();
    await ReplySustainTests.ask(host, chat, claude, "two");
    await ReplySustainTests.ask(host, chat, gemini, "three");
    host.timer.jump(ReplySustainTests.hour + 1);
    await ReplySustainTests.ask(host, chat, gemini, "four");

    const ran = host.adapter.requests.map(t => `${t.provider?.id === work.id ? "work" : t.provider?.id === spare.id ? "spare" : "other"}/${t.requested.model}`);
    Assert.areEqual("work/gemini-neon,spare/claude-opus,work/claude-opus,spare/claude-opus,spare/claude-opus", ran.join(","));
  }

  @TestMethod
  public async saysInAReplyStoppedAtAPoolsLimitTheResetItsStatusHolds(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, gemini } = await ReplySustainTests.arrangePoolsAsync(host);
    await host.teammates.updateAsync(TeammateUpdateParams.of(gemini.id, { sustain: false }));
    const later = new Date(host.timer.now() + 48 * ReplySustainTests.hour).toISOString();
    host.planUsage.record("fake", work.id, [new PlanWindow(PlanWindowName.Weekly, 100, later, null, null, false, null, "gemini")], new Date(0).toISOString());
    host.adapter.limits.set(`${work.id}/gemini-neon`, new UsageLimit(new Date(host.timer.now() + ReplySustainTests.hour).toISOString()));

    await ReplySustainTests.ask(host, chat, gemini, "one");

    const [error] = await ReplySustainTests.errorsAsync(host, chat);
    Assert.isTrue(error?.includes(Resources.formatUsageLimitResets(Resources.formatSustainResetTime(later, new Date()))) ?? false, String(error));
    Assert.areEqual(`true ${later}`, host.planUsage.list().map(t => `${t.usedUp} ${t.usedUpUntil}`).join());
    await host.planUsage.whenKeptAsync();
    Assert.areEqual(`${work.id}/gemini ${later}`, [...await new AccountLimits(host.context).listStopsAsync()]
      .map(([account, stop]) => `${account.key} ${stop.resetsAt}`).join(), "Sustain kept a stop of its own");
  }

  @TestMethod
  public async movesATeammateToTheOtherLimitOfItsOwnAccountAndNamesEachLimitOnceBothAreUsedUp(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, gemini } = await ReplySustainTests.arrangePoolsAsync(host);
    await host.teammates.updateAsync(TeammateUpdateParams.of(gemini.id, { fallbacks: [new TeammateFallback(work.id, "claude-opus", "low")] }));
    host.adapter.limits.set(`${work.id}/gemini-neon`, new UsageLimit(null));

    await ReplySustainTests.ask(host, chat, gemini, "one");
    host.adapter.limits.set(work.id, new UsageLimit(null));
    await ReplySustainTests.ask(host, chat, gemini, "two");

    Assert.areEqual("gemini-neon,claude-opus,claude-opus", host.adapter.requests.map(t => String(t.requested.model)).join(","));
    Assert.areEqual("Fake provider · Work (Gemini) is full, Gem goes on with Fake provider · Work (Claude and GPT)",
      (await ReplySustainTests.notesAsync(host, chat)).join("|"));
    Assert.areEqual("undefined", await ReplySustainTests.movedFieldAsync(host, chat, Resources.sustainResetsAtField));
    const now = new Date(host.timer.now());
    const named = (pool: string): string => Resources.formatSustainEntryReset(Resources.formatStoppedPool(ReplySustainTests.stopped("Work"), pool), null, now, false);
    Assert.isTrue((await ReplySustainTests.errorsAsync(host, chat)).at(-1)?.includes(Resources.formatSustainAllOut([named("Gemini"), named("Claude and GPT")])) ?? false,
      (await ReplySustainTests.errorsAsync(host, chat)).join("|"));
  }

  @TestMethod
  @TestData("Held")
  @TestData("Refused")
  @TestData("Unread")
  public async handsOverToANewSessionWhereTheSessionIsStillHeldRefusedOrItsCopyDoesntReadBack(carry: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    const result = carry === "Held" ? SessionCarry.Held : carry === "Refused" ? SessionCarry.Refused : SessionCarry.Unread;
    host.adapter.carrySession = (): Promise<SessionCarry> => Promise.resolve(result);
    host.adapter.limits.set(work.id, new UsageLimit(null));

    await ReplySustainTests.ask(host, chat, bob, "one");

    const requests = host.adapter.requests;
    Assert.areEqual([work.id, spare.id].join(","), requests.map(t => t.provider?.id).join(","));
    Assert.areEqual("null,null", requests.map(t => String(t.resumeNativeSessionId)).join(","));
    Assert.areEqual(Resources.formatSustainMoved("Work", "Spare", "Bob"), (await ReplySustainTests.notesAsync(host, chat)).join("|"));
    Assert.areEqual(carry === "Held" ? Resources.sustainSessionHeld : Resources.sustainSessionNew,
      await ReplySustainTests.movedFieldAsync(host, chat, Resources.sustainSessionField));
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async carriesNoSessionForAProviderThatCarriesNoneOrHasNoWayToCarryOne(carriesSessions: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    const carried: string[] = [];
    host.adapter.descriptor = ProviderKind.fromJson({ ...host.adapter.descriptor.toJson(), carriesSessions });
    if (!carriesSessions)
      host.adapter.carrySession = (from, to, session): Promise<SessionCarry> => {
        carried.push(`${from?.id}>${to.id}|${session}`);
        return Promise.resolve(SessionCarry.Carried);
      };
    host.adapter.limits.set(work.id, new UsageLimit(null));

    await ReplySustainTests.ask(host, chat, bob, "one");

    Assert.areEqual(0, carried.length);
    Assert.areEqual("null,null", host.adapter.requests.map(t => String(t.resumeNativeSessionId)).join(","));
    Assert.areEqual([work.id, spare.id].join(","), host.adapter.requests.map(t => t.provider?.id).join(","));
  }

  @TestMethod
  public async keepsWithEachMoveNoteTheFirstPromptItsNewSessionWasSentAndNoneWithTheNoteOfAChainWithNoEntryLeft(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    host.adapter.limits.set(work.id, new UsageLimit(new Date(ReplySustainTests.hour).toISOString()));
    await ReplySustainTests.ask(host, chat, bob, "one");
    host.adapter.limits.delete(work.id);
    await ReplySustainTests.ask(host, chat, bob, "two");
    host.timer.jump(ReplySustainTests.hour + 1);
    await ReplySustainTests.takeBackAsync(host, bob);
    await ReplySustainTests.dropKeptAsync(host, work);
    await ReplySustainTests.ask(host, chat, bob, "three");
    host.adapter.limits.set(work.id, new UsageLimit(null));
    host.adapter.limits.set(spare.id, new UsageLimit(null));
    await ReplySustainTests.dropKeptAsync(host, spare);
    await ReplySustainTests.ask(host, chat, bob, "four");

    const requests = host.adapter.requests;
    Assert.areEqual([work.id, spare.id, spare.id, work.id, work.id, spare.id].join(","), requests.map(t => t.provider?.id).join(","));
    Assert.areEqual("null,null,session-2,null,session-4,null", requests.map(t => String(t.resumeNativeSessionId)).join(","));
    const payloads = (await ReplySustainTests.sustainDetailsAsync(host, chat)).map(t => ReplySustainTests.objectOf(t.payload));
    Assert.areEqual([1, 3, 5].map(t => requests[t]?.prompt ?? null).map(t => String(t)).join("|"),
      payloads.map(t => String(t[Resources.sustainHandoverField])).join("|"));
    Assert.areEqual("undefined,undefined,undefined", payloads.map(t => String(t[Resources.sustainStoppedField])).join(","));
    Assert.areEqual("undefined,undefined,undefined", payloads.map(t => String(t[Resources.sustainReadsField])).join(","));
    for (const carried of payloads.slice(0, 3).map(t => t[Resources.sustainCarriedField])) {
      Assert.isTrue(Array.isArray(carried) && carried.length > 0);
      Assert.isTrue(Array.isArray(carried) && String(carried.at(-1)).startsWith(Resources.formatHandoverCarriedAnswer(true, false) ?? String.empty));
    }
    Assert.isTrue(requests[1]?.prompt.includes("one") ?? false);
    Assert.isTrue(requests[3]?.prompt.includes("three") ?? false);
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async saysThatANewSessionStartedWhereTheCarriedOrKeptOneCouldntGoOn(isCarried: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, bob } = await ReplySustainTests.arrangeAsync(host, true);
    if (isCarried)
      host.adapter.carrySession = (): Promise<SessionCarry> => Promise.resolve(SessionCarry.Carried);
    host.adapter.limits.set(work.id, new UsageLimit(new Date(ReplySustainTests.hour).toISOString()));
    host.adapter.emptied = ["session-1"];
    await ReplySustainTests.ask(host, chat, bob, "one");
    if (!isCarried) {
      host.adapter.limits.delete(work.id);
      host.timer.jump(ReplySustainTests.hour + 1);
      await ReplySustainTests.takeBackAsync(host, bob);
      await ReplySustainTests.ask(host, chat, bob, "two");
    }

    const last = host.adapter.requests.at(-1);
    const [note] = (await ReplySustainTests.sustainDetailsAsync(host, chat)).slice(-1).map(t => ReplySustainTests.objectOf(t.payload));
    Assert.areEqual("session-1", last?.resumeNativeSessionId);
    Assert.areEqual(isCarried ? "Its session couldn't go on there, so a new one started."
      : "Its session couldn't go on there, so a new one started, with a handover of the chat.", note?.[Resources.sustainSessionField]);
    Assert.areEqual(isCarried ? undefined : last?.freshPrompt, note?.[Resources.sustainHandoverField]);
  }

  @TestMethod
  public async saysWhenThePoolTheSessionLeftResetsAndNotThePoolOfTheTeammatesOwnModelThere(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, gemini } = await ReplySustainTests.arrangePoolsAsync(host);
    const other = await host.createProviderAsync("fake", "Other");
    await host.teammates.updateAsync(TeammateUpdateParams.of(gemini.id,
      { fallbacks: [spare, other].map(t => new TeammateFallback(t.id, "claude-opus", "low")) }));
    const [ownPool, leftPool] = [48, 24].map(t => new Date(host.timer.now() + t * ReplySustainTests.hour).toISOString());
    host.adapter.limits.set(`${work.id}/gemini-neon`, new UsageLimit(null));
    await ReplySustainTests.ask(host, chat, gemini, "one");
    host.planUsage.record("fake", spare.id, [["gemini", ownPool], ["3p", leftPool]].map(([pool, at]) =>
      new PlanWindow(PlanWindowName.Weekly, 100, String(at), null, null, false, null, String(pool))), new Date(0).toISOString());

    await ReplySustainTests.ask(host, chat, gemini, "two");

    Assert.areEqual([work.id, spare.id, other.id].join(","), host.adapter.requests.map(t => t.provider?.id).join(","));
    Assert.areEqual(leftPool, (await ReplySustainTests.movedFieldAsync(host, chat, Resources.sustainResetsAtField)).split("|").at(-1));
  }

  @TestMethod
  public async keepsALimitThroughARestartOfTheEngine(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    host.adapter.limits.set(work.id, new UsageLimit(null));
    await ReplySustainTests.ask(host, chat, bob, "one");
    host.adapter.limits.delete(work.id);
    await host.engine.shutdown();
    const engine = new ChatEngine(host.context, host.projects, host.chats, host.messages, host.approvals, host.providers, host.teammates, host.registry,
      host.events, null, undefined, null, undefined, host.tasks, null, null, null, null, null, null, undefined, undefined, host.timer);

    await engine.sendAsync(new MessageSendParams(chat.id, "@Bob two", null, null, [], [bob.id]));
    await engine.waitForIdle();
    await engine.shutdown();

    Assert.areEqual([work.id, spare.id, spare.id].join(","), host.adapter.requests.map(t => t.provider?.id).join(","));
  }

  @TestMethod
  public async resumesASessionKeptBeforeItsAccountWasOnTheTeammatesOwnAccount(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, bob } = await ReplySustainTests.arrangeAsync(host, true);
    await ReplySustainTests.ask(host, chat, bob, "one");
    await host.chats.setMemberSessionAsync(new ChatMemberParams(chat.id, bob.id), "kept-session", false);

    await ReplySustainTests.ask(host, chat, bob, "two");

    Assert.areEqual([work.id, work.id].join(","), host.adapter.requests.map(t => t.provider?.id).join(","));
    Assert.areEqual("kept-session", host.adapter.requests[1]?.resumeNativeSessionId);
    Assert.areEqual(0, (await ReplySustainTests.notesAsync(host, chat)).length);
  }

  @TestMethod
  public async keepsTheTurnOnItsOwnAccountAfterALimitWhileSustainIsOff(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, bob } = await ReplySustainTests.arrangeAsync(host, false);
    host.adapter.limits.set(work.id, new UsageLimit(null));

    await ReplySustainTests.ask(host, chat, bob, "one");
    await ReplySustainTests.ask(host, chat, bob, "two");

    Assert.areEqual([work.id, work.id].join(","), host.adapter.requests.map(t => t.provider?.id).join(","));
    Assert.areEqual(0, (await ReplySustainTests.notesAsync(host, chat)).length);
    Assert.areEqual(2, host.log.lines.filter(t => t === Resources.formatReplyFailed("fake", work.id, Resources.usageLimitTurnKind)).length);
  }

  @TestMethod
  public async movesNothingAfterAFailureThatIsNotAUsageLimit(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, bob } = await ReplySustainTests.arrangeAsync(host, true);
    host.adapter.outcome = TurnOutcome.Failed;
    host.adapter.error = "The fixture failed";

    await ReplySustainTests.ask(host, chat, bob, "one");
    host.adapter.outcome = TurnOutcome.Completed;
    host.adapter.error = null;
    await ReplySustainTests.ask(host, chat, bob, "two");

    Assert.areEqual([work.id, work.id].join(","), host.adapter.requests.map(t => t.provider?.id).join(","));
    Assert.areEqual(0, (await ReplySustainTests.notesAsync(host, chat)).length);
    Assert.isTrue(host.log.lines.includes(Resources.formatReplyFailed("fake", work.id, Resources.failedTurnKind)));
  }

  @TestMethod
  public async writesAReplyStoppedAtAUsageLimitAsOneLineNamingTheAccountAndItsResetOnceAPlanReadingGivesIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, bob } = await ReplySustainTests.arrangeAsync(host, false);
    const reset = new Date(host.timer.now() + ReplySustainTests.hour).toISOString();
    host.adapter.limits.set(work.id, new UsageLimit(reset));
    await ReplySustainTests.ask(host, chat, bob, "one");
    host.timer.jump(ReplySustainTests.hour + 1);
    const next = new Date(host.timer.now() + ReplySustainTests.hour).toISOString();
    host.adapter.limits.set(work.id, new UsageLimit(null));
    await ReplySustainTests.ask(host, chat, bob, "two");
    const before = await ReplySustainTests.errorsAsync(host, chat);
    await host.adapter.lastListener?.onPlanUsageAsync([new PlanWindow(PlanWindowName.FiveHour, 100, next)], new Date(host.timer.now() + 1).toISOString());

    const stoppedUntil = (time: string): string => ReplySustainTests.said(Resources.formatUsageLimitStopped(ReplySustainTests.stopped("Work"),
      Resources.formatUsageLimitResets(time)));
    const stopped = stoppedUntil(Resources.formatSustainResetTime(reset, new Date()));
    Assert.areEqual([stopped, ReplySustainTests.said(Resources.formatUsageLimitStopped(ReplySustainTests.stopped("Work"), null))].join("|"), before.join("|"));
    const errors = await ReplySustainTests.errorsAsync(host, chat);
    Assert.areEqual([stopped, stoppedUntil(Resources.formatSustainResetTime(next, new Date()))].join("|"), errors.join("|"));
    const payloads = (await ReplySustainTests.repliesAsync(host, chat)).flatMap(t => t.details.filter(d => d.kind === DetailKind.Error))
      .map(t => ReplySustainTests.objectOf(t.payload));
    Assert.areEqual("true,true", payloads.map(t => String(t[Resources.sustainStoppedField])).join(","));
    Assert.areEqual([stoppedUntil(`<${reset}>`), stoppedUntil(`<${next}>`)].join("|"), (await ReplySustainTests.markedErrorsAsync(host, chat)).join("|"));
  }

  @TestMethod
  public async namesTheResetAnEarlierRefusalGaveWhereTheNextOneGivesNone(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, bob } = await ReplySustainTests.arrangeAsync(host, false);
    const reset = new Date(host.timer.now() + ReplySustainTests.hour).toISOString();
    host.adapter.limits.set(work.id, new UsageLimit(reset));
    await ReplySustainTests.ask(host, chat, bob, "one");
    host.adapter.limits.set(work.id, new UsageLimit(null));

    await ReplySustainTests.ask(host, chat, bob, "two");

    const [first, second] = await ReplySustainTests.errorsAsync(host, chat);
    Assert.isTrue(first?.includes(Resources.formatUsageLimitResets(Resources.formatSustainResetTime(reset, new Date()))) ?? false, String(first));
    Assert.areEqual(first, second);
  }

  @TestMethod
  public async staysOnItsOwnAccountWhenEveryFallbackIsOutToo(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    host.adapter.limits.set(spare.id, new UsageLimit(null));
    const spareOnly = await host.teammates.createAsync(new TeammateCreateParams("Sam", "Implement", spare.id, Harness.Provider, "model-s", "low"));
    await ReplySustainTests.ask(host, chat, spareOnly, "fills the spare");
    host.adapter.limits.set(work.id, new UsageLimit(null));

    await ReplySustainTests.ask(host, chat, bob, "one");
    await ReplySustainTests.ask(host, chat, bob, "two");

    Assert.areEqual([spare.id, work.id, work.id].join(","), host.adapter.requests.map(t => t.provider?.id).join(","));
    const now = new Date(host.timer.now());
    const allOut = ReplySustainTests.allOut("Work", [Resources.formatSustainEntryReset(ReplySustainTests.stopped("Work"), null, now, true),
      Resources.formatSustainEntryReset(ReplySustainTests.stopped("Spare"), null, now, false)]);
    Assert.areEqual([ReplySustainTests.said(Resources.formatUsageLimitStopped(ReplySustainTests.stopped("Spare"), null)), allOut, allOut].join("|"),
      (await ReplySustainTests.errorsAsync(host, chat)).join("|"));
    Assert.areEqual(0, (await ReplySustainTests.notesAsync(host, chat)).length);
  }

  @TestMethod
  public async endsALimitWithoutAResetAtThePlanReadAfterItThatShowsRoomAndNotAtAnEarlierOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    host.timer.jump(1000);
    host.planUsage.record("fake", work.id, [new PlanWindow(PlanWindowName.FiveHour, 40, null)], new Date(500).toISOString());
    host.adapter.limits.set(work.id, new UsageLimit(null));
    await ReplySustainTests.ask(host, chat, bob, "one");
    host.adapter.limits.delete(work.id);

    await ReplySustainTests.takeBackAsync(host, bob);
    await ReplySustainTests.ask(host, chat, bob, "two");
    host.timer.jump(1000);
    host.planUsage.record("fake", work.id, [new PlanWindow(PlanWindowName.FiveHour, 100, null)], new Date(1500).toISOString());
    await ReplySustainTests.takeBackAsync(host, bob);
    await ReplySustainTests.ask(host, chat, bob, "three");
    host.planUsage.record("fake", work.id, [new PlanWindow(PlanWindowName.FiveHour, 60, null)], new Date(1800).toISOString());
    await ReplySustainTests.takeBackAsync(host, bob);
    await ReplySustainTests.ask(host, chat, bob, "four");

    Assert.areEqual([work.id, spare.id, spare.id, spare.id, work.id].join(","), host.adapter.requests.map(t => t.provider?.id).join(","));
  }

  @TestMethod
  public async movesToTheFallbackWhosePlanResetsSoonestWhenTheTeammateAsksForThatButOnlyOnceTheOneInUseIsUsedUp(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    const soon = await host.createProviderAsync("fake", "Soon");
    const fallbacks = [new TeammateFallback(spare.id, "fake-small", "low"), new TeammateFallback(soon.id, "fake-large", "high")];
    host.planUsage.record("fake", spare.id, [new PlanWindow(PlanWindowName.FiveHour, 10, new Date(5 * ReplySustainTests.hour).toISOString())], new Date(0).toISOString());
    host.planUsage.record("fake", soon.id, [new PlanWindow(PlanWindowName.FiveHour, 90, new Date(ReplySustainTests.hour).toISOString())], new Date(0).toISOString());
    host.adapter.limits.set(work.id, new UsageLimit(new Date(ReplySustainTests.hour).toISOString()));
    await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { fallbacks, resetsSoonestFirst: false }));
    await ReplySustainTests.ask(host, chat, bob, "one");

    await ReplySustainTests.ask(host, chat, bob, "in list order");
    await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { resetsSoonestFirst: true }));
    await ReplySustainTests.ask(host, chat, bob, "soonest first");
    const second = await host.createChatAsync(await host.openProjectAsync("beta"));
    await ReplySustainTests.ask(host, second, bob, "stays in a new chat");
    host.adapter.limits.set(spare.id, new UsageLimit(new Date(5 * ReplySustainTests.hour).toISOString()));
    await ReplySustainTests.ask(host, second, bob, "moves on");

    Assert.areEqual([work.id, spare.id, spare.id, spare.id, spare.id, spare.id, soon.id].join(","), host.adapter.requests.map(t => t.provider?.id).join(","));
    Assert.areEqual("fake-large", host.adapter.requests[6]?.requested.model);
    Assert.areEqual(Resources.formatSustainMoved("Work", "Spare", "Bob"), (await ReplySustainTests.notesAsync(host, chat)).join("|"));
  }

  @TestMethod
  public async readsTheUsageOfAccountsWhoseResetHasPassedAgainBeforeItChoosesAndTakesOneThatCantBeReadLast(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare: unread, bob } = await ReplySustainTests.arrangeAsync(host, true);
    const reset = await host.createProviderAsync("fake", "Just reset");
    const days = await host.createProviderAsync("fake", "In days");
    const windowAt = (hours: number): PlanWindow => new PlanWindow(PlanWindowName.Weekly, 10, new Date(hours * ReplySustainTests.hour).toISOString());
    for (const [provider, hours] of [[unread, 1], [reset, 1], [days, 72]] as const)
      host.planUsage.record("fake", provider.id, [windowAt(hours)], new Date(0).toISOString());
    const read: (string | undefined)[] = [];
    host.adapter.readPlanUsage = provider => {
      read.push(provider?.id);
      return Promise.resolve(provider?.id === reset.id ? new PlanReading([windowAt(170)]) : null);
    };
    await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { resetsSoonestFirst: true,
      fallbacks: [unread, reset, days].map(t => new TeammateFallback(t.id, "fake-small", "low")) }));
    host.timer.jump(2 * ReplySustainTests.hour);

    for (const provider of [work, days, reset]) {
      host.adapter.limits.set(provider.id, new UsageLimit(new Date(200 * ReplySustainTests.hour).toISOString()));
      await ReplySustainTests.ask(host, chat, bob, "go on");
    }

    Assert.areEqual([work, days, days, reset, reset, unread].map(t => t.label).join(),
      host.adapter.requests.map(t => t.provider?.label).join());
    Assert.areEqual([unread.id, reset.id].join(), read.join());
  }

  @TestMethod
  public async asksAQuestionOnTheAccountThatResetsFirstOnceTheUsageOfTheOneThatJustResetIsReadAgain(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.models = ["model-b"];
    const { work, spare: reset, bob } = await ReplySustainTests.arrangeAsync(host, true);
    const days = await host.createProviderAsync("fake", "In days");
    host.adapter.descriptor = ProviderKind.fromJson({ ...host.adapter.descriptor.toJson(), reportsLimits: true });
    const order = await host.engine.saveAccountOrderAsync(new AccountOrder("fake", true, [work.id, days.id, reset.id], [], true, work.id));
    const at = (hours: number): string => new Date(hours * ReplySustainTests.hour).toISOString();
    const windowAt = (hours: number): PlanWindow => new PlanWindow(PlanWindowName.Weekly, 10, at(hours));
    host.planUsage.stop("fake", work.id, null, at(200));
    host.planUsage.record("fake", days.id, [windowAt(72)], at(0));
    const arrange = (nextReset: number): void => {
      host.planUsage.forgetAccount("fake", reset.id);
      host.planUsage.record("fake", reset.id, [windowAt(1)], at(0));
      host.timer.jump(2 * ReplySustainTests.hour);
      host.adapter.readPlanUsage = () => Promise.resolve(new PlanReading([windowAt(nextReset)]));
    };

    const asked: string[] = [];
    for (const nextReset of [50, 100]) {
      arrange(nextReset);
      const selected = await host.engine.teammateQuestionAccountAsync(bob);
      const isRead = await host.engine.renewForTeammateQuestionAsync(bob, selected);
      asked.push(`${selected === days.id} ${isRead} ${await host.engine.teammateQuestionAccountAsync(bob) === reset.id}`);
      arrange(nextReset);
      const direct = await host.engine.questionAccountAsync(order, work.id, null, []) ?? "none";
      const isReadAgain = await host.engine.renewForQuestionAsync(order, work.id, direct);
      asked.push(`${direct === days.id} ${isReadAgain} ${await host.engine.questionAccountAsync(order, work.id, null, []) === reset.id}`);
    }

    Assert.areEqual("true true true,true true true,true true false,true true false", asked.join());
  }

  @TestMethod
  public async readsNoUsageForAQuestionThatStaysOnItsAccountWhileAnotherAccountsResetHasPassed(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.models = ["model-b"];
    const { work, spare: reset, bob } = await ReplySustainTests.arrangeAsync(host, true);
    host.adapter.descriptor = ProviderKind.fromJson({ ...host.adapter.descriptor.toJson(), reportsLimits: true });
    const at = (hours: number): string => new Date(hours * ReplySustainTests.hour).toISOString();
    host.planUsage.record("fake", reset.id, [new PlanWindow(PlanWindowName.FiveHour, 10, at(1))], at(0));
    host.timer.jump(2 * ReplySustainTests.hour);
    const read: (string | undefined)[] = [];
    host.adapter.readPlanUsage = provider => {
      read.push(provider?.id);
      return Promise.resolve(null);
    };

    const waits: boolean[] = [];
    await host.engine.saveAccountOrderAsync(new AccountOrder("fake", true, [work.id, reset.id], [], true));
    for (const inUse of [work.id, reset.id]) {
      const order = await host.engine.useAccountAsync(new ProviderIdParams(inUse));
      const selected = await host.engine.teammateQuestionAccountAsync(bob);
      waits.push(selected !== inUse, await host.engine.renewForTeammateQuestionAsync(bob, selected),
        await host.engine.renewForQuestionAsync(order, work.id, inUse));
    }
    await host.engine.saveAccountOrderAsync(new AccountOrder("fake", false, [work.id, reset.id], [], true, work.id));
    waits.push(await host.engine.renewForTeammateQuestionAsync(bob, reset.id));
    waits.push(await host.engine.renewForQuestionAsync(new AccountOrder("fake", true, [work.id, reset.id], [], true, null), work.id, work.id));

    Assert.isFalse(waits.includes(true), waits.join());
    Assert.areEqual(0, read.length);
  }

  @TestMethod
  public async runsTheMovedTurnOnTheAccountItChoseWhenTheOrderChangesWhileItsSessionIsCarried(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    const soon = await host.createProviderAsync("fake", "Soon");
    const fallbacks = [new TeammateFallback(spare.id, "fake-small", "low"), new TeammateFallback(soon.id, "fake-large", "high")];
    host.planUsage.record("fake", spare.id, [new PlanWindow(PlanWindowName.FiveHour, 10, new Date(5 * ReplySustainTests.hour).toISOString())], new Date(0).toISOString());
    host.planUsage.record("fake", soon.id, [new PlanWindow(PlanWindowName.FiveHour, 90, new Date(ReplySustainTests.hour).toISOString())], new Date(0).toISOString());
    await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { fallbacks, resetsSoonestFirst: false }));
    const carried: string[] = [];
    host.adapter.carrySession = async (from, to, session): Promise<SessionCarry> => {
      carried.push(`${from?.id}>${to.id}|${session}`);
      await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { resetsSoonestFirst: true }));
      return SessionCarry.Carried;
    };
    host.adapter.limits.set(work.id, new UsageLimit(new Date(ReplySustainTests.hour).toISOString()));

    await ReplySustainTests.ask(host, chat, bob, "one");

    const requests = host.adapter.requests;
    Assert.areEqual([work.id, spare.id].join(","), requests.map(t => t.provider?.id).join(","));
    Assert.areEqual("null,session-1", requests.map(t => String(t.resumeNativeSessionId)).join(","));
    Assert.areEqual("fake-small", requests[1]?.requested.model);
    Assert.areEqual(`${work.id}>${spare.id}|session-1`, carried.join(","));
    Assert.areEqual(Resources.formatSustainMoved("Work", "Spare", "Bob"), (await ReplySustainTests.notesAsync(host, chat)).join("|"));
  }

  @TestMethod
  public async tellsTheOtherAccountOfTheMessagesSentIntoTheReplyThatStopped(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, bob } = await ReplySustainTests.arrangeAsync(host, true);
    host.adapter.carrySession = (): Promise<SessionCarry> => Promise.resolve(SessionCarry.Carried);
    host.adapter.detailTexts = ["Reading.", "Still reading."];
    host.adapter.limits.set(work.id, new UsageLimit(null));
    host.adapter.holdTurn = async (): Promise<void> => {
      host.adapter.holdTurn = null;
      const reply = (await ReplySustainTests.repliesAsync(host, chat)).at(-1);
      const at = "2100-01-01T00:00:00.000Z";
      await host.messages.insertAsync(new Message("steer", chat.id, await host.messages.nextSequenceAsync(chat.id), MessageAuthor.User, null, MessageStatus.Completed,
        [new MessageDetail(0, DetailKind.Text, "Only the short ones", { [Resources.steeredIntoField]: String(reply?.id) }, at)], null, at, null, at));
    };

    await ReplySustainTests.ask(host, chat, bob, "one");

    const request = host.adapter.requests[1];
    const written = Resources.formatSustainContinued(["Reading.", "Still reading.", `${Resources.steeredLabel}User: Only the short ones`].join("\n\n"));
    Assert.areEqual("session-1", request?.resumeNativeSessionId);
    Assert.areEqual(written, request?.prompt);
    Assert.isTrue(request?.freshPrompt?.endsWith(`\n\n${written}`) ?? false, String(request?.freshPrompt));
  }

  @TestMethod
  public async continuesALimitedReplyOnTheNextEntryAheadOfAQueuedMessageWithWhatItWrote(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    host.adapter.limits.set(work.id, new UsageLimit(null));
    const gate = Promise.withResolvers<void>();
    host.adapter.holdTurn = (): Promise<void> => {
      host.adapter.holdTurn = null;
      return gate.promise;
    };
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob one", null, null, [], [bob.id]));
    await host.adapter.requested(1);
    await host.engine.addWaitingAsync(new WaitingMessageAddParams(await host.askAsync(new MessageSendParams(chat.id, "two", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id),
      MessageDelivery.Queue));
    gate.resolve();
    await host.adapter.requested(3);
    await host.engine.waitForIdle();

    const requests = host.adapter.requests;
    Assert.areEqual([work.id, spare.id, (await host.providerOfAsync()).id].join(","), requests.map(t => t.provider?.id).join(","));
    Assert.isTrue(requests[1]?.prompt.endsWith(Resources.formatSustainContinued("Working")) ?? false);
    Assert.isTrue(requests[1]?.prompt.includes("one") ?? false);
    Assert.isFalse(requests[1]?.prompt.includes("two") ?? true);
    Assert.isNull(requests[1]?.resumeNativeSessionId ?? null);
    const replies = (await host.messages.listAsync(new MessageListParams(chat.id, null))).filter(t => t.teammateId === bob.id);
    Assert.areEqual(`${MessageStatus.Moved},${MessageStatus.Completed}`, replies.map(t => t.status).join(","));
    Assert.areEqual(replies[0]?.inReplyTo, replies[1]?.inReplyTo);
    Assert.areEqual("Working", replies[0]?.details.map(t => t.text).join("|"));
    Assert.isNotNull(replies[0]?.endedAt ?? null);
    Assert.areEqual(0, ReplySustainTests.failuresPublished(host, bob.id));
    const isCreated = (name: string, payload: JsonValue): boolean => name === EventName.MessageCreated && Message.fromJson(payload).id === replies[1]?.id;
    const isMoved = (name: string, payload: JsonValue): boolean => name === EventName.MessageUpdated && Message.fromJson(payload).status === MessageStatus.Moved;
    const events = host.listener.events;
    Assert.areEqual(1, events.filter(t => isMoved(t.name, t.payload)).length);
    Assert.isTrue(events.findIndex(t => isCreated(t.name, t.payload)) < events.findIndex(t => isMoved(t.name, t.payload)));
  }

  @TestMethod
  @TestData("reply")
  @TestData("running")
  @TestData("chat")
  public async endsTheWholeReplyWhenItIsStoppedWhileTheEngineLooksForAnotherAccount(stop: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    host.adapter.limits.set(work.id, new UsageLimit(null));
    const looking = ReplySustainTests.holdLookingAt(host, spare);
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob one", null, null, [], [bob.id]));
    await looking.started;
    const [sought] = await ReplySustainTests.repliesAsync(host, chat);
    const id = String(sought?.id);
    const stopped = stop === "reply" ? host.engine.cancelAsync(new MessageIdParams(id))
      : stop === "running" ? host.engine.stopRunningAsync(new MessageIdsParams([id])) : host.engine.cancelChatAsync(new ChatIdParams(chat.id));
    looking.goOn();
    await stopped;
    await host.engine.waitForIdle();
    const replies = await ReplySustainTests.repliesAsync(host, chat);

    Assert.areEqual(MessageStatus.Running, sought?.status);
    Assert.areEqual("Cancelled: Working", replies.map(t => `${t.status}: ${t.details.map(d => d.text).join("|")}`).join());
    Assert.areEqual(1, host.adapter.requests.length);
    Assert.areEqual(0, ReplySustainTests.failuresPublished(host, bob.id));
  }

  @TestMethod
  public async interruptsAReplyAnUpdateStopsWhileTheEngineLooksForAnotherAccount(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    host.adapter.limits.set(work.id, new UsageLimit(null));
    const looking = ReplySustainTests.holdLookingAt(host, spare);
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob one", null, null, [], [bob.id]));
    await looking.started;
    host.engine.prepareUpdate();
    const closed = host.engine.shutdown();
    looking.goOn();
    await closed;
    const replies = await ReplySustainTests.repliesAsync(host, chat);

    Assert.areEqual(`Interrupted: Working|${Resources.replyInterruptedByUpdate}`, replies.map(t => `${t.status}: ${t.details.map(d => d.text).join("|")}`).join());
  }

  @TestMethod
  public async stopsTheReplyThatGoesOnWhenTheStopComesAsTheMoveIsStored(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, bob } = await ReplySustainTests.arrangeAsync(host, true);
    host.adapter.limits.set(work.id, new UsageLimit(null));
    const updateAsync = host.messages.updateAsync.bind(host.messages);
    const stops: Promise<unknown>[] = [];
    host.messages.updateAsync = async (message, transaction) => {
      await updateAsync(message, transaction);
      if (message.status === MessageStatus.Moved)
        stops.push(host.engine.cancelAsync(new MessageIdParams(message.id)));
    };
    await ReplySustainTests.ask(host, chat, bob, "one");
    await Promise.all(stops);

    Assert.areEqual("Moved,Cancelled", (await ReplySustainTests.repliesAsync(host, chat)).map(t => t.status).join());
    Assert.areEqual(1, host.adapter.requests.length);
  }

  @TestMethod
  public async keepsAHelpersStepThatWaitsBehindTheMoveOnceAndTheReplyMoved(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    host.adapter.limits.set(work.id, new UsageLimit(null));
    host.adapter.afterDetails = async (): Promise<void> => {
      host.adapter.afterDetails = null;
      await host.adapter.lastListener?.onTaskStartedAsync(new TaskStart("a1", "Explore", () => Promise.resolve(), "a1"));
      await host.adapter.lastListener?.onDetailAsync(new TurnDetail(DetailKind.SubAgent, "Explore",
        new SubAgent("a1", "Explore", "Explore", null, SubAgentStatus.Running, true).toJson(), "a1"));
    };
    const looking = ReplySustainTests.holdLookingAt(host, spare);
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob one", null, null, [], [bob.id]));
    await looking.started;
    const listener = host.adapter.lastListener;
    const [read, storing, saving] = [Promise.withResolvers<void>(), Promise.withResolvers<void>(), Promise.withResolvers<void>()];
    const isSavedAsync = host.messages.isSavedAsync.bind(host.messages);
    const insertAsync = host.messages.insertAsync.bind(host.messages);
    const updateHeldAsync = host.messages.updateHeldAsync.bind(host.messages);
    const updateStreamedAsync = host.messages.updateStreamedAsync.bind(host.messages);
    host.messages.isSavedAsync = async message => {
      const isSaved = await isSavedAsync(message);
      read.resolve();
      await storing.promise;
      return isSaved;
    };
    host.messages.insertAsync = async (message, transaction) => {
      storing.resolve();
      await saving.promise;
      await insertAsync(message, transaction);
    };
    host.messages.updateHeldAsync = (message, held, isStreamed) => {
      saving.resolve();
      return updateHeldAsync(message, held, isStreamed);
    };
    host.messages.updateStreamedAsync = message => {
      saving.resolve();
      return updateStreamedAsync(message);
    };

    const late = listener?.onDetailAsync(new TurnDetail(DetailKind.Command, "npm test", null, "n-1", "a1"));
    await read.promise;
    looking.goOn();
    await late;
    await host.engine.waitForIdle();
    const replies = await ReplySustainTests.repliesAsync(host, chat);

    Assert.areEqual("Moved,Completed", replies.map(t => t.status).join());
    Assert.areEqual("Working|Explore|npm test", replies[0]?.details.map(t => t.text).join("|"));
  }

  @TestMethod
  public async failsAReplyAtItsLimitWhenItsMoveCantBeStoredAndKeepsNoReplyThatGoesOn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, bob } = await ReplySustainTests.arrangeAsync(host, true);
    host.adapter.limits.set(work.id, new UsageLimit(null));
    const updateAsync = host.messages.updateAsync.bind(host.messages);
    host.messages.updateAsync = async (message, transaction) => {
      if (message.status === MessageStatus.Moved)
        throw new Error("The move can't be stored.");
      await updateAsync(message, transaction);
    };
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob one", null, null, [], [bob.id]));
    await Assert.throwsAsync(() => host.engine.waitForIdle(), Error);
    const replies = await ReplySustainTests.repliesAsync(host, chat);

    Assert.areEqual(`Failed: Working|${Resources.formatUsageLimitStoppedSaying(
      Resources.formatUsageLimitStopped(ReplySustainTests.stopped("Work"), null), "Fixture reached its usage limit")}`,
      replies.map(t => `${t.status}: ${t.details.map(d => d.text).join("|")}`).join());
    Assert.areEqual(1, ReplySustainTests.failuresPublished(host, bob.id));
  }

  @TestMethod
  public async readsAnOutsideMessageWhoseReplyStopsAtALimitAsWorkingWhileItsContinuationRunsThenAsAnsweredWithTheContinuationsText(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { work, bob } = await ReplySustainTests.arrangeAsync(host, true);
    host.adapter.limits.set(work.id, new UsageLimit(null));
    host.adapter.turnTexts = [["Started"], ["Continued"]];
    const gate = Promise.withResolvers<void>();
    host.adapter.holdTurn = (request: TurnRequest): Promise<void> => request.provider?.id === work.id ? Promise.resolve() : gate.promise;
    const handle = await host.engine.sendOutsideAsync(bob.id, "one", "Codex");
    await host.adapter.requested(2);
    const working = await host.engine.readOutsideAsync(handle);
    host.adapter.holdTurn = null;
    gate.resolve();
    await host.engine.waitForIdle();
    const answered = await host.engine.readOutsideAsync(handle);

    Assert.areEqual(OutsideReplyState.Working, working.state);
    Assert.areEqual(`${OutsideReplyState.Answered} Continued`, `${answered.state} ${answered.text}`);
  }

  @TestMethod
  public async readsAnOutsideMessageWhoseReplyStoppedAtALimitAsWorkingWhileTheEngineStillDecidesItsContinuation(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    host.adapter.limits.set(work.id, new UsageLimit(null));
    host.adapter.turnTexts = [["Started"], ["Continued"]];
    const deciding = Promise.withResolvers<void>();
    const gate = Promise.withResolvers<void>();
    const findWindowTokensAsync = host.messages.findWindowTokensAsync.bind(host.messages);
    host.messages.findWindowTokensAsync = async (providerId, model) => {
      if (providerId === spare.id) {
        deciding.resolve();
        await gate.promise;
      }
      return findWindowTokensAsync(providerId, model);
    };
    const handle = await host.engine.sendOutsideAsync(bob.id, "one", "Codex");
    await deciding.promise;
    const stored = await host.context.database.connection.queryAsync(new SqlQuery("SELECT json_extract(json, '$.status') AS status FROM messages WHERE json_extract(json, '$.teammateId') = ?",
      [bob.id]));
    const undecided = await host.engine.readOutsideAsync(handle);
    host.messages.findWindowTokensAsync = findWindowTokensAsync;
    gate.resolve();
    await host.engine.waitForIdle();
    const answered = await host.engine.readOutsideAsync(handle);

    Assert.areEqual(MessageStatus.Running, stored.map(t => t.readString("status")).join());
    Assert.areEqual(OutsideReplyState.Working, undecided.state);
    Assert.areEqual(`${OutsideReplyState.Answered} Continued`, `${answered.state} ${answered.text}`);
  }

  @TestMethod
  @TestData("every one of its provider", "All Fake provider accounts are full.", 1)
  @TestData("another is unused", "Fake provider · Work and Fake provider · Spare are full.", 1)
  @TestData("another is unused and off", "All Fake provider accounts are full.", 1)
  @TestData("the second is off", null, null)
  @TestData("no other is used", "Fake provider · Work is full.", 2)
  public async tellsWhichAccountsAreFullAndWhenTheFirstIsBackOnlyWhenUsageIsAllThatStopsTheTeammate(setting: string, title: string | null, back: number | null): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, setting !== "no other is used");
    for (const [index, provider] of [spare, work].entries())
      host.adapter.limits.set(provider.id, new UsageLimit(new Date((index + 1) * ReplySustainTests.hour).toISOString()));
    if (setting.startsWith("another")) {
      const other = await host.createProviderAsync("fake", "Other");
      await host.providers.setEnabledAsync(new ProviderEnabledParams(other.id, !setting.endsWith("off")));
    }
    if (setting === "the second is off")
      await host.providers.setEnabledAsync(new ProviderEnabledParams(spare.id, false));

    await ReplySustainTests.ask(host, chat, bob, "one");

    const failure = (await ReplySustainTests.repliesAsync(host, chat)).at(-1)?.details.find(t => t.kind === DetailKind.Error);
    const full = FullAccounts.ofPayload(failure?.payload ?? null);
    Assert.areEqual(title, full?.title ?? null);
    Assert.areEqual(Object.isNull(back) ? null : new Date(back * ReplySustainTests.hour).toISOString(), full?.backAt ?? null);
  }

  @TestMethod
  public async namesTheSameFullAccountsAlikeForTeammatesThatUseThemInOppositeOrders(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    await host.createProviderAsync("fake", "Unused");
    const created = await host.teammates.createAsync(new TeammateCreateParams("Ann", "Review", spare.id, Harness.Provider, "model-b", "low"));
    const ann = await host.teammates.updateAsync(TeammateUpdateParams.of(created.id,
      { sustain: true, fallbacks: [new TeammateFallback(work.id, "fake-small", "low")] }));
    for (const provider of [work, spare])
      host.adapter.limits.set(provider.id, new UsageLimit(null));

    await ReplySustainTests.ask(host, chat, bob, "one");
    await ReplySustainTests.ask(host, chat, ann, "two");

    const full = (await ReplySustainTests.repliesAsync(host, chat)).flatMap(t => t.details.map(d => FullAccounts.ofPayload(d.payload)))
      .filter(t => !Object.isNull(t));
    Assert.areEqual([work.id, spare.id].toSorted().join(", "), [...new Set(full.map(t => t.key))].join("|"));
    Assert.areEqual(2, full.length);
  }

  @TestMethod
  public async publishesTheFailureOfAReplyOnlyOnceNoEntryIsLeft(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    host.adapter.limits.set(work.id, new UsageLimit(null));
    host.adapter.limits.set(spare.id, new UsageLimit(null));
    const handle = await host.engine.sendOutsideAsync(bob.id, "one", "Codex");
    await host.engine.waitForIdle();

    Assert.areEqual(1, ReplySustainTests.failuresPublished(host, bob.id));
    Assert.areEqual(OutsideReplyState.Failed, (await host.engine.readOutsideAsync(handle)).state);
  }

  @TestMethod
  public async publishesTheFailureOfAReplyOnceDecidingItsContinuationFails(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    host.adapter.limits.set(work.id, new UsageLimit(null));
    const findWindowTokensAsync = host.messages.findWindowTokensAsync.bind(host.messages);
    host.messages.findWindowTokensAsync = async (providerId, model) => {
      if (providerId === spare.id)
        throw new Error("The window's tokens can't be read.");
      return findWindowTokensAsync(providerId, model);
    };
    const handle = await host.engine.sendOutsideAsync(bob.id, "one", "Codex");
    await Assert.throwsAsync(() => host.engine.waitForIdle(), Error);

    Assert.areEqual(1, ReplySustainTests.failuresPublished(host, bob.id));
    Assert.areEqual(OutsideReplyState.Failed, (await host.engine.readOutsideAsync(handle)).state);
  }

  @TestMethod
  public async triesEachEntryOnceInAChainAndNamesEveryEntrysResetWhenNoneIsLeft(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    const other = await host.createProviderAsync("fake", "Other");
    await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { fallbacks: [new TeammateFallback(spare.id, null, null), new TeammateFallback(other.id, null, null)] }));
    const reset = new Date(2 * ReplySustainTests.hour).toISOString();
    host.adapter.limits.set(work.id, new UsageLimit(reset));
    host.adapter.limits.set(spare.id, new UsageLimit(null));
    host.adapter.limits.set(other.id, new UsageLimit(reset));

    await ReplySustainTests.ask(host, chat, bob, "one");

    Assert.areEqual([work.id, spare.id, other.id].join(","), host.adapter.requests.map(t => t.provider?.id).join(","));
    const now = new Date(host.timer.now());
    const allOut = ReplySustainTests.allOut("Other", [Resources.formatSustainEntryReset(ReplySustainTests.stopped("Work"), reset, now, true),
      Resources.formatSustainEntryReset(ReplySustainTests.stopped("Spare"), null, now, false),
      Resources.formatSustainEntryReset(ReplySustainTests.stopped("Other"), reset, now, false)]);
    Assert.areEqual(allOut, (await ReplySustainTests.errorsAsync(host, chat)).at(-1));
    Assert.areEqual(allOut.replaceAll(Resources.formatSustainResetTime(reset, now), `<${reset}>`), (await ReplySustainTests.markedErrorsAsync(host, chat)).at(-1));
    const replies = (await host.messages.listAsync(new MessageListParams(chat.id, null))).filter(t => t.teammateId === bob.id);
    Assert.areEqual(`${MessageStatus.Moved},${MessageStatus.Moved},${MessageStatus.Failed}`, replies.map(t => t.status).join(","));
    Assert.isTrue(host.adapter.requests[2]?.prompt.endsWith(Resources.formatSustainContinued("Working")) ?? false);
  }

  @TestMethod
  public async continuesOnTheNextEntryWhenTheTeammatesOwnAccountCanNoLongerReply(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    host.adapter.limits.set(work.id, new UsageLimit(null));
    host.adapter.afterDetails = async (): Promise<void> => {
      await host.providers.setEnabledAsync(new ProviderEnabledParams(work.id, false));
    };

    await ReplySustainTests.ask(host, chat, bob, "one");

    Assert.areEqual([work.id, spare.id].join(","), host.adapter.requests.map(t => t.provider?.id).join(","));
    Assert.areEqual(`${MessageStatus.Moved},${MessageStatus.Completed}`, (await ReplySustainTests.repliesAsync(host, chat)).map(t => t.status).join(","));
  }

  @TestMethod
  @TestData("", "It stopped at a usage limit before it wrote anything. Go on from there.")
  @TestData("The build passed, so I run the tests.", Resources.formatSustainContinued("The build passed, so I run the tests."))
  public async goesOnOnTheNextEntryAfterALimitInATurnTheProviderStartedByItselfAndKeepsToItAfterwards(written: string, told: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    await ReplySustainTests.ask(host, chat, bob, "one");

    await ReplySustainTests.wokenAsync(host, new TurnWake("item-1", "npm run build"), written, new UsageLimit(new Date(ReplySustainTests.hour).toISOString()));
    await ReplySustainTests.ask(host, chat, bob, "two");

    const requests = host.adapter.requests;
    Assert.areEqual([work.id, spare.id, spare.id].join(","), requests.map(t => t.provider?.id).join(","));
    Assert.isTrue(requests[1]?.prompt.endsWith(["one", Resources.formatSustainWoken(Resources.formatWakeNote(null, "npm run build")), told]
      .join(Resources.transcriptSeparator)) ?? false, requests[1]?.prompt);
    const messages = await host.messages.listAsync(new MessageListParams(chat.id, null));
    const [answer, woken, continued] = messages.filter(t => t.teammateId === bob.id);
    Assert.areEqual([MessageStatus.Completed, MessageStatus.Moved, MessageStatus.Completed].join(","),
      [answer, woken, continued].map(t => t?.status).join(","));
    Assert.areEqual(`${answer?.id},${answer?.inReplyTo}`, `${woken?.inReplyTo},${continued?.inReplyTo}`);
  }

  @TestMethod
  public async answersThePersonsMessageOnTheNextEntryWhenATurnThatFollowedAnotherSelfStartedTurnReachesTheLimit(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    await ReplySustainTests.ask(host, chat, bob, "one");
    const first = await ReplySustainTests.wokenAsync(host, new TurnWake("item-1", "npm run build"), "I start the tests.", null);

    await ReplySustainTests.wokenAsync(host, new TurnWake("item-2", "npm test"), "", new UsageLimit(null), null, first);

    const replies = (await host.messages.listAsync(new MessageListParams(chat.id, null))).filter(t => t.teammateId === bob.id);
    Assert.areEqual(spare.id, host.adapter.requests.at(-1)?.provider?.id);
    Assert.areEqual(replies[1]?.id, replies[2]?.inReplyTo);
    Assert.areEqual(replies[0]?.inReplyTo, replies.at(-1)?.inReplyTo);
    Assert.areEqual(4, replies.length);
  }

  @TestMethod
  @TestData("/review the last change")
  @TestData("/compact")
  public async sendsNoCommandFromTheMessageAboveWhenATurnTheProviderStartedByItselfGoesOnOnTheNextEntry(command: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    await ReplySustainTests.ask(host, chat, bob, "one");
    await ReplySustainTests.ask(host, chat, bob, command);

    await ReplySustainTests.wokenAsync(host, new TurnWake("item-1", "npm run build"), "", new UsageLimit(null));

    const requests = host.adapter.requests;
    const last = requests.at(-1);
    Assert.areEqual([work.id, work.id, spare.id].join(","), requests.map(t => t.provider?.id).join(","));
    Assert.areEqual([command, null].join(","), [requests.at(-2)?.command, last?.command].join(","));
    Assert.areEqual(command === "/compact", requests.at(-2)?.compacts);
    Assert.isFalse(last?.compacts ?? true);
    Assert.isTrue(last?.prompt.includes(Resources.formatSustainWoken(Resources.formatWakeNote(null, "npm run build"))) ?? false, last?.prompt);
  }

  @TestMethod
  public async tellsTheThirdEntryWhatWokeTheTeammateWhenTheSecondReachesItsLimitToo(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    const other = await host.createProviderAsync("fake", "Other");
    await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { fallbacks: [spare, other].map(u => new TeammateFallback(u.id, null, null)) }));
    await ReplySustainTests.ask(host, chat, bob, "/review");
    host.adapter.limits.set(spare.id, new UsageLimit(null));

    await ReplySustainTests.wokenAsync(host, new TurnWake("item-1", "npm run build"), "", new UsageLimit(null));

    const requests = host.adapter.requests;
    Assert.areEqual([work.id, spare.id, other.id].join(","), requests.map(t => t.provider?.id).join(","));
    Assert.isTrue(requests[2]?.prompt.endsWith([Resources.formatSustainWoken(Resources.formatWakeNote(null, "npm run build")),
      Resources.formatSustainContinued("Working")].join(Resources.transcriptSeparator)) ?? false, requests[2]?.prompt);
    Assert.isNull(requests[2]?.command ?? null);
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async startsNoContinuationForAnIdleCompactionThatReachesTheLimitButStartsTheNextTurnElsewhereIfItCan(sustain: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, sustain);
    await ReplySustainTests.ask(host, chat, bob, "one");

    await ReplySustainTests.wokenAsync(host, new TurnWake(null, null, true), "", new UsageLimit(new Date(ReplySustainTests.hour).toISOString()));
    const started = host.adapter.requests.length;
    const compacted = (await ReplySustainTests.repliesAsync(host, chat)).at(-1);
    const again = await host.adapter.lastListener?.onWakeAsync(new TurnWake(null, null, true));
    await ReplySustainTests.ask(host, chat, bob, "two");

    Assert.areEqual(1, started);
    Assert.areEqual(`Completed: ${Resources.idleCompactionLimitNote}`, `${compacted?.status}: ${compacted?.details.map(t => t.text).join("|")}`);
    Assert.areEqual(0, ReplySustainTests.failuresPublished(host, bob.id));
    Assert.isNull(again ?? null);
    Assert.areEqual([work.id, sustain ? spare.id : work.id].join(","), host.adapter.requests.map(t => t.provider?.id).join(","));
  }

  @TestMethod
  public async startsNoContinuationForASelfStartedTurnWhosePersonsMessageIsGone(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await ReplySustainTests.arrangeAsync(host, true);
    await ReplySustainTests.ask(host, chat, bob, "one");
    const first = await ReplySustainTests.wokenAsync(host, new TurnWake("item-1", "npm run build"), "I start the tests.", null);
    const [asked] = await host.messages.listAsync(new MessageListParams(chat.id, null));
    await host.context.database.connection.executeAsync(new SqlQuery("UPDATE messages SET json = json_set(json, '$.inReplyTo', NULL) WHERE id != ?",
      [String(asked?.id)]));

    await ReplySustainTests.wokenAsync(host, new TurnWake("item-2", "npm test"), "", new UsageLimit(null), null, first);

    Assert.areEqual(1, host.adapter.requests.length);
  }

  @TestMethod
  public async notesOnTheProviderASignInRefusedInATurnTheProviderStartedByItself(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, bob } = await ReplySustainTests.arrangeAsync(host, false);
    await ReplySustainTests.ask(host, chat, bob, "one");
    host.adapter.signInCheck = new SignInCheck(AuthStatus.LoggedOut, null, null, null);

    await ReplySustainTests.wokenAsync(host, new TurnWake("item-1", "npm run build"), "", null, ReplyAction.SignIn);

    await host.until("the noted sign-in", async () => (await host.providers.findAsync(work.id))?.authStatus === AuthStatus.LoggedOut);
    Assert.areEqual(1, host.adapter.requests.length);
  }

  @TestMethod
  @TestData(false, "during", false, AuthStatus.Expired)
  @TestData(false, "during", true, AuthStatus.LoggedIn)
  @TestData(false, "check", true, AuthStatus.LoggedIn)
  @TestData(true, "before", false, AuthStatus.Expired)
  @TestData(true, "before", true, AuthStatus.LoggedIn)
  @TestData(true, "during", false, AuthStatus.Expired)
  @TestData(true, "during", true, AuthStatus.LoggedIn)
  @TestData(true, "check", true, AuthStatus.LoggedIn)
  public async notesARefusedSignInOnlyOnTheAccountItsWorkBeganOn(isWake: boolean, moment: string, isReplaced: boolean, noted: AuthStatus): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, bob } = await ReplySustainTests.arrangeAsync(host, false);
    const checkOf = (account: string): SignInCheck => new SignInCheck(AuthStatus.LoggedIn, new ProviderIdentity(account, "plus"), "1.0.0", null);
    const replaceAt = async (now: string): Promise<void> => {
      if (now !== moment)
        return;
      host.adapter.signInCheck = checkOf(isReplaced ? "other@example.com" : "dev@example.com");
      await host.providers.checkAsync(new ProviderIdParams(work.id));
    };
    host.adapter.signInCheck = checkOf("dev@example.com");
    await host.providers.checkAsync(new ProviderIdParams(work.id));
    const refuseAsync = async (): Promise<void> => {
      await replaceAt("during");
      if (moment === "check")
        host.adapter.signInCheck = checkOf("other@example.com");
    };

    if (isWake) {
      await ReplySustainTests.ask(host, chat, bob, "one");
      await replaceAt("before");
      await ReplySustainTests.wokenAsync(host, new TurnWake("item-1", "npm run build"), "", null, ReplyAction.SignIn, null, refuseAsync);
    }
    else {
      host.adapter.outcome = TurnOutcome.Failed;
      host.adapter.error = "The sign-in was refused.";
      host.adapter.action = ReplyAction.SignIn;
      host.adapter.holdTurn = refuseAsync;
      await ReplySustainTests.ask(host, chat, bob, "one");
    }

    Assert.areEqual(moment === "check" ? 2 : 3, host.adapter.checkedProviders.length);
    Assert.areEqual(noted, (await host.providers.findAsync(work.id))?.authStatus);
  }

  @TestMethod
  public async forgetsAChatsSustainAttemptsWithTheChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, bob } = await ReplySustainTests.arrangeAsync(host, true);
    host.adapter.limits.set(work.id, new UsageLimit(null));
    await ReplySustainTests.ask(host, chat, bob, "one");
    const countAsync = async (): Promise<number> => (await host.context.database.connection.queryAsync(new SqlQuery("SELECT COUNT(*) AS n FROM sustainAttempts", [])))[0]?.readInteger("n") ?? -1;
    const before = await countAsync();

    await host.chats.deleteAsync(new ChatIdParams(chat.id));

    Assert.areEqual("1,0", [before, await countAsync()].join(","));
  }

  @TestMethod
  public async namesResetsOnTheFirstOutEntryThatSaysWhenItResetsWhenAnEntryAheadOfItDoesnt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    const reset = new Date(2 * ReplySustainTests.hour).toISOString();
    host.adapter.limits.set(work.id, new UsageLimit(null));
    host.adapter.limits.set(spare.id, new UsageLimit(reset));

    await ReplySustainTests.ask(host, chat, bob, "one");

    const now = new Date(host.timer.now());
    Assert.areEqual(ReplySustainTests.allOut("Spare", [Resources.formatSustainEntryReset(ReplySustainTests.stopped("Work"), null, now, false),
      Resources.formatSustainEntryReset(ReplySustainTests.stopped("Spare"), reset, now, true)]), (await ReplySustainTests.errorsAsync(host, chat)).at(-1));
  }

  @TestMethod
  public async staysWithoutAMovedBackNoteWhenEveryEntryIsOutAfterAMove(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    host.adapter.limits.set(work.id, new UsageLimit(null));
    await ReplySustainTests.ask(host, chat, bob, "one");
    host.adapter.limits.delete(work.id);
    host.adapter.limits.set(spare.id, new UsageLimit(null));
    await ReplySustainTests.ask(host, chat, bob, "two");
    host.adapter.limits.delete(spare.id);

    await ReplySustainTests.ask(host, chat, bob, "three");

    Assert.areEqual([work.id, spare.id, spare.id, work.id].join(","), host.adapter.requests.map(t => t.provider?.id).join(","));
    const now = new Date(host.timer.now());
    const allOut = ReplySustainTests.allOut("Spare", [Resources.formatSustainEntryReset(ReplySustainTests.stopped("Work"), null, now, true),
      Resources.formatSustainEntryReset(ReplySustainTests.stopped("Spare"), null, now, false)]);
    Assert.areEqual(Resources.formatSustainMoved("Work", "Spare", "Bob"), (await ReplySustainTests.notesAsync(host, chat)).join("|"));
    Assert.areEqual(allOut, (await ReplySustainTests.errorsAsync(host, chat)).at(-1));
  }

  @TestMethod
  public async namesTheAccountTheSessionLeftWhenItMovesOnFromAFallback(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    const extra = await host.createProviderAsync("fake", "Extra");
    await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { fallbacks: [new TeammateFallback(spare.id, "fake-small", "low"), new TeammateFallback(extra.id, null, null)],
      resetsSoonestFirst: false }));
    host.adapter.limits.set(work.id, new UsageLimit(null));
    await ReplySustainTests.ask(host, chat, bob, "one");
    host.adapter.limits.set(spare.id, new UsageLimit(null));
    await ReplySustainTests.ask(host, chat, bob, "two");
    host.adapter.limits.clear();

    await ReplySustainTests.ask(host, chat, bob, "three");

    Assert.areEqual([work.id, spare.id, spare.id, extra.id, extra.id].join(","), host.adapter.requests.map(t => t.provider?.id).join(","));
    Assert.areEqual([Resources.formatSustainMoved("Work", "Spare", "Bob"),
      Resources.formatSustainMoved("Spare", "Extra", "Bob")].join("|"), (await ReplySustainTests.notesAsync(host, chat)).join("|"));
  }

  @TestMethod
  public async goesOnWithoutAMoveNoteWhenTheFullAccountIsRemovedAsTheMoveIsStored(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    const other = await host.createProviderAsync("fake", "Other");
    await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { fallbacks: [spare, other].map(t => new TeammateFallback(t.id, null, null)) }));
    host.adapter.limits.set(work.id, new UsageLimit(null));
    host.adapter.limits.set(spare.id, new UsageLimit(null));
    const updateAsync = host.messages.updateAsync.bind(host.messages);
    const removals: Promise<void>[] = [];
    host.messages.updateAsync = async (message, transaction) => {
      await updateAsync(message, transaction);
      if (message.status === MessageStatus.Moved && message.provenance?.providerId === spare.id)
        removals.push(host.providers.deleteAsync(new ProviderIdParams(spare.id)));
    };

    await ReplySustainTests.ask(host, chat, bob, "one");
    await Promise.all(removals);

    Assert.areEqual(1, removals.length);
    Assert.areEqual([work.id, spare.id, other.id].join(","), host.adapter.requests.map(t => t.provider?.id).join(","));
    Assert.areEqual("Moved,Moved,Completed", (await ReplySustainTests.repliesAsync(host, chat)).map(t => t.status).join());
    Assert.areEqual(Resources.formatSustainMoved("Work", "Spare", "Bob"), (await ReplySustainTests.notesAsync(host, chat)).join("|"));
  }

  @TestMethod
  public async saysTheAccountTheSessionLeftIsTurnedOffSignedOutOrOfAKindNoLongerThereWhenThatIsWhyItMoves(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    const other = new FakeProviderAdapter("other");
    ReplySustainTests.mark(other, ["edit"], new ModeMarks(["edit"], []));
    ReplySustainTests.mark(host.adapter, ["edit"], new ModeMarks(["edit"], []));
    host.registry.register(other);
    const extra = await host.createProviderAsync("fake", "Extra");
    const far = await host.createProviderAsync("other", "Far");
    const last = await host.createProviderAsync("fake", "Last");
    const fallbacks = [spare, extra, far].map(t => new TeammateFallback(t.id, null, null));
    await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { fallbacks, resetsSoonestFirst: false }));
    host.adapter.limits.set(work.id, new UsageLimit(null));
    const signedIn = host.adapter.signInCheck;
    await ReplySustainTests.ask(host, chat, bob, "one");
    await host.providers.setEnabledAsync(new ProviderEnabledParams(spare.id, false));
    await ReplySustainTests.ask(host, chat, bob, "two");
    host.adapter.signInCheck = new SignInCheck(AuthStatus.LoggedOut, null, null, null);
    await host.providers.checkAsync(new ProviderIdParams(extra.id));
    host.adapter.signInCheck = signedIn;
    await ReplySustainTests.ask(host, chat, bob, "three");
    host.registry.unregister("other");
    await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { fallbacks: [...fallbacks, new TeammateFallback(last.id, null, null)] }));

    await ReplySustainTests.ask(host, chat, bob, "four");

    const notes = await ReplySustainTests.notesAsync(host, chat);
    Assert.areEqual([work.id, spare.id, extra.id, last.id].join(","), host.adapter.requests.map(t => t.provider?.id).join(","));
    Assert.areEqual(["Work is full, Bob goes on with Spare", "Spare is turned off, Bob goes on with Extra",
      "Fake provider · Extra is signed out, Bob goes on with Fake provider · Far",
      "other · Far is of a kind TeamRun doesn't have, Bob goes on with Fake provider · Last"].join("|"),
    notes.join("|"));
  }

  @TestMethod
  public async endsALimitWithoutAResetAtThePlanResetItsFailedTurnReportedWithNoLaterRead(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    const reset = new Date(ReplySustainTests.hour).toISOString();
    host.adapter.limits.set(work.id, new UsageLimit(null));
    host.adapter.afterDetails = async (): Promise<void> => {
      host.adapter.afterDetails = null;
      await host.adapter.lastListener?.onPlanUsageAsync([new PlanWindow(PlanWindowName.FiveHour, 100, reset)], new Date(host.timer.now()).toISOString());
    };
    await ReplySustainTests.ask(host, chat, bob, "one");
    host.adapter.limits.delete(work.id);

    await ReplySustainTests.takeBackAsync(host, bob);
    await ReplySustainTests.ask(host, chat, bob, "two");
    host.timer.jump(ReplySustainTests.hour);
    await ReplySustainTests.takeBackAsync(host, bob);
    await ReplySustainTests.ask(host, chat, bob, "three");

    Assert.areEqual([work.id, spare.id, spare.id, work.id].join(","), host.adapter.requests.map(t => t.provider?.id).join(","));
    Assert.areEqual(Resources.formatSustainFollowed("Work", "Bob"), (await ReplySustainTests.notesAsync(host, chat)).at(-1));
  }

  @TestMethod
  public async letsATurnRunningWhenAnotherChatRecordsItsLimitEndThereAndMovesBothChatsNextTurns(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat: first, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    const second = await host.createChatAsync(await host.openProjectAsync("beta"));
    const gate = Promise.withResolvers<void>();
    host.adapter.holdTurn = (): Promise<void> => {
      host.adapter.holdTurn = null;
      return gate.promise;
    };
    await host.engine.sendAsync(new MessageSendParams(first.id, "@Bob held", null, null, [], [bob.id]));
    await host.adapter.requested(1);
    host.adapter.limits.set(work.id, new UsageLimit(null));
    await host.engine.sendAsync(new MessageSendParams(second.id, "@Bob limited", null, null, [], [bob.id]));
    await host.until("the second chat's reply moves", async () => (await ReplySustainTests.repliesAsync(host, second)).some(t => t.status === MessageStatus.Moved));
    host.adapter.limits.delete(work.id);
    gate.resolve();
    await host.engine.waitForIdle();

    await host.engine.sendAsync(new MessageSendParams(first.id, "@Bob after", null, null, [], [bob.id]));
    await host.engine.sendAsync(new MessageSendParams(second.id, "@Bob after", null, null, [], [bob.id]));
    await host.engine.waitForIdle();

    Assert.areEqual([work.id, work.id, spare.id, spare.id, spare.id].join(","), host.adapter.requests.map(t => t.provider?.id).join(","));
    Assert.areEqual(`${MessageStatus.Completed},${MessageStatus.Completed}`, (await ReplySustainTests.repliesAsync(host, first)).map(t => t.status).join(","));
    Assert.areEqual(`${MessageStatus.Moved},${MessageStatus.Completed},${MessageStatus.Completed}`, (await ReplySustainTests.repliesAsync(host, second)).map(t => t.status).join(","));
    Assert.areEqual("1,1", [(await ReplySustainTests.notesAsync(host, first)).length, (await ReplySustainTests.notesAsync(host, second)).length].join(","));
  }

  @TestMethod
  public async namesTheTeammatesOwnAccountWhenAChatsFirstTurnMoves(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat: first, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    const second = await host.createChatAsync(await host.openProjectAsync("beta"));
    host.adapter.limits.set(work.id, new UsageLimit(null));
    await ReplySustainTests.ask(host, first, bob, "one");
    host.adapter.limits.delete(work.id);

    await ReplySustainTests.ask(host, second, bob, "two");

    Assert.areEqual(spare.id, host.adapter.requests.at(-1)?.provider?.id);
    Assert.isNull(host.adapter.requests.at(-1)?.resumeNativeSessionId ?? null);
    Assert.areEqual(Resources.formatSustainMoved("Work", "Spare", "Bob"),
      (await ReplySustainTests.notesAsync(host, second)).join("|"));
  }

  @TestMethod
  public async continuesOnTheTeammatesOwnAccountWhenItsResetPassesDuringTheMovedTurn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    host.adapter.limits.set(work.id, new UsageLimit(new Date(ReplySustainTests.hour).toISOString()));
    await ReplySustainTests.ask(host, chat, bob, "one");
    host.adapter.limits.delete(work.id);
    host.adapter.limits.set(spare.id, new UsageLimit(null));
    host.adapter.afterDetails = (): void => {
      host.adapter.afterDetails = null;
      host.timer.jump(ReplySustainTests.hour + 1);
    };

    await ReplySustainTests.ask(host, chat, bob, "two");

    Assert.areEqual([work.id, spare.id, spare.id, work.id].join(","), host.adapter.requests.map(t => t.provider?.id).join(","));
    Assert.areEqual([MessageStatus.Moved, MessageStatus.Completed, MessageStatus.Moved, MessageStatus.Completed].join(","),
      (await ReplySustainTests.repliesAsync(host, chat)).map(t => t.status).join(","));
    Assert.areEqual([Resources.formatSustainMoved("Work", "Spare", "Bob"), Resources.formatSustainMoved("Spare", "Work", "Bob")].join("|"),
      (await ReplySustainTests.notesAsync(host, chat)).join("|"));
    Assert.areEqual(0, (await ReplySustainTests.errorsAsync(host, chat)).filter(t => t.includes("Every Sustain entry is out")).length);
  }

  @TestMethod
  public async startsNoContinuationWhenTheFailedReplyIsStopped(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, bob } = await ReplySustainTests.arrangeAsync(host, true);
    const stops = ReplySustainTests.onLimit(host, bob, t => host.engine.cancelAsync(new MessageIdParams(t.id)));

    await ReplySustainTests.limitedOnce(host, chat, work, bob, stops);
  }

  @TestMethod
  public async startsNoContinuationWhenTheChatsRepliesAreCancelled(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, bob } = await ReplySustainTests.arrangeAsync(host, true);
    const stops = ReplySustainTests.onLimit(host, bob, () => host.engine.cancelChatAsync(new ChatIdParams(chat.id)));

    await ReplySustainTests.limitedOnce(host, chat, work, bob, stops);
  }

  @TestMethod
  public async namesWhyEachEntryWasPassedOverWhenNoneIsLeft(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    const off = await host.createProviderAsync("fake", "Off");
    await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { fallbacks: [new TeammateFallback(spare.id, "fake-small", "low"), new TeammateFallback(off.id, null, null)],
      resetsSoonestFirst: false }));
    await host.providers.setEnabledAsync(new ProviderEnabledParams(off.id, false));
    host.adapter.limits.set(work.id, new UsageLimit(new Date(ReplySustainTests.hour).toISOString()));
    host.adapter.limits.set(spare.id, new UsageLimit(null));
    host.adapter.afterDetails = (): void => {
      if (host.adapter.requests.length === 2)
        host.timer.jump(ReplySustainTests.hour + 1);
    };

    await ReplySustainTests.ask(host, chat, bob, "one");

    Assert.areEqual([work.id, spare.id].join(","), host.adapter.requests.map(t => t.provider?.id).join(","));
    Assert.areEqual(ReplySustainTests.allOut("Spare", [Resources.formatSustainEntryTried(ReplySustainTests.stopped("Work")),
      Resources.formatSustainEntryReset(ReplySustainTests.stopped("Spare"), null, new Date(host.timer.now()), true),
      Resources.formatSustainEntryUnavailable(ReplySustainTests.stopped("Off"))]), (await ReplySustainTests.errorsAsync(host, chat)).at(-1));
  }

  @TestMethod
  public async handsOverTheFirstMessageAndTheNewestTurnsThatFitTheTargetsWindowAndNamesTheTurnsLeftOut(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, bob } = await ReplySustainTests.arrangeAsync(host, true);
    const pad = "p".repeat(4_500);
    host.adapter.usage = new ReplyUsage(10, 10, null, new ContextUsage(100, 20_000, null));
    for (const text of [`first ${pad}`, `second ${pad}`, `third ${pad}`])
      await ReplySustainTests.ask(host, chat, bob, text);
    host.adapter.usage = null;
    host.adapter.limits.set(work.id, new UsageLimit(new Date(ReplySustainTests.hour).toISOString()));
    await ReplySustainTests.ask(host, chat, bob, "four");
    host.adapter.limits.delete(work.id);
    host.timer.jump(ReplySustainTests.hour + 1);
    await ReplySustainTests.takeBackAsync(host, bob);

    await ReplySustainTests.dropKeptAsync(host, work);
    await ReplySustainTests.ask(host, chat, bob, "five");

    const request = host.adapter.requests.at(-1);
    const messages = await host.messages.listAsync(new MessageListParams(chat.id, null));
    const second = messages.find(t => t.details.some(d => d.text.includes("second")));
    const prompt = request?.prompt ?? String.empty;
    Assert.areEqual(`${work.id}|null`, `${request?.provider?.id}|${request?.resumeNativeSessionId ?? null}`);
    Assert.isTrue(prompt.includes(`first ${pad}`) && prompt.includes(`third ${pad}`) && prompt.includes("five"));
    Assert.isFalse(prompt.includes("second"));
    Assert.isTrue(prompt.includes(Resources.formatHandoverLeftOut([Resources.formatHandoverRange((second?.sequence ?? 0) - 1, second?.sequence ?? 0)], chat.id)));
  }

  @TestMethod
  public async writesEachToolCallOnOneLineAndCutsALongResultInTheHistoryButNotInWhatTheFailedReplyWrote(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, bob } = await ReplySustainTests.arrangeAsync(host, true);
    host.adapter.detailTexts = [];
    await ReplySustainTests.ask(host, chat, bob, "zero");
    host.adapter.detailTexts = ["Working"];
    host.adapter.extraDetails = [new TurnDetail(DetailKind.Command, `Ran listing${Resources.lineSeparator}${"o".repeat(3_000)}`, { command: "ls", status: "completed" }, "run-1"),
      new TurnDetail(DetailKind.Command, "Ran pwd", { command: "pwd", status: "completed" }, "run-2"),
      new TurnDetail(DetailKind.Note, "r".repeat(2_500), { toolUseId: "tool-1" }, "result-1"), new TurnDetail(DetailKind.Note, "a passing note", null, "note-1")];
    await ReplySustainTests.ask(host, chat, bob, "one");
    host.adapter.limits.set(work.id, new UsageLimit(null));

    await ReplySustainTests.ask(host, chat, bob, "two");

    const first = (await ReplySustainTests.repliesAsync(host, chat))[1];
    const prompt = host.adapter.requests.at(-1)?.prompt ?? String.empty;
    const sequence = first?.sequence ?? 0;
    Assert.isTrue(prompt.includes("zero"));
    Assert.isTrue(prompt.includes(Resources.formatHandoverTool("Ran listing")) && prompt.includes(`${Resources.formatHandoverTool("Ran pwd")}${Resources.lineSeparator}`));
    Assert.isTrue(prompt.includes(Resources.formatHandoverCut(1_000, sequence)) && prompt.includes(Resources.formatHandoverCut(500, sequence)));
    Assert.isTrue(prompt.includes("o".repeat(3_000)) && prompt.includes("r".repeat(2_500)));
    Assert.isFalse(prompt.includes("a passing note"));
  }

  @TestMethod
  public async handsOverALongStoppedReplyEachTimeItMovesAndSaysWhatItShortened(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    const other = await host.createProviderAsync("fake", "Other");
    await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { fallbacks: [new TeammateFallback(spare.id, null, null), new TeammateFallback(other.id, null, null)] }));
    host.adapter.detailTexts = ["Working"];
    host.adapter.extraDetails = Array.from({ length: 300 }, (_, index) => new TurnDetail(DetailKind.Command,
      [`Ran step ${index}`, "o".repeat(3_600), `exit ${index}`].join(Resources.lineSeparator), { command: "run", status: "completed" }, `run-${index}`));
    for (const provider of [work, spare])
      host.adapter.limits.set(provider.id, new UsageLimit(null));

    await ReplySustainTests.ask(host, chat, bob, "one");

    const requests = host.adapter.requests;
    const carried = (await ReplySustainTests.sustainDetailsAsync(host, chat)).map(t => ReplySustainTests.objectOf(t.payload)[Resources.sustainCarriedField]);
    const most = Handover.budgetOf(null, [], []);
    Assert.areEqual([work.id, spare.id, other.id].join(","), requests.map(t => t.provider?.id).join(","));
    Assert.areEqual(`${MessageStatus.Moved},${MessageStatus.Moved},${MessageStatus.Completed}`, (await ReplySustainTests.repliesAsync(host, chat)).map(t => t.status).join(","));
    for (const { prompt } of requests.slice(1)) {
      Assert.isTrue(Handover.bytesOf(prompt) <= most, `${Handover.bytesOf(prompt)}`);
      Assert.isTrue(prompt.includes("one") && prompt.includes("Working"));
      Assert.isTrue(prompt.includes([Resources.formatHandoverTool("Ran step 0"), "exit 0"].join(Resources.lineSeparator)));
      Assert.isTrue(prompt.includes([Resources.formatHandoverTool("Ran step 299"), "o".repeat(3_600), "exit 299"].join(Resources.lineSeparator)));
    }
    Assert.isTrue(carried.length === 2 && carried.every(t => Array.isArray(t) && String(t.at(-1)).includes("older steps shortened")), JSON.stringify(carried));
  }

  @TestMethod
  public async keepsAHandoverWithinWhatTheProviderTakesInOnePrompt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    host.adapter.promptMaximumBytes = 20_000;
    host.adapter.extraDetails = Array.from({ length: 20 }, (_, index) => new TurnDetail(DetailKind.Command,
      ["Ran", "o".repeat(1_900)].join(Resources.lineSeparator), { command: "run", status: "completed" }, `run-${index}`));
    host.adapter.limits.set(work.id, new UsageLimit(null));

    await ReplySustainTests.ask(host, chat, bob, "one");

    const last = host.adapter.requests.at(-1);
    Assert.areEqual(spare.id, last?.provider?.id);
    Assert.isTrue(Handover.bytesOf(last?.prompt ?? String.empty) <= 20_000 && last?.prompt.includes("o".repeat(1_900)) === true);
  }

  @TestMethod
  public async skipsAnEntryWhoseWindowHasNoRoomForTheHandoverAndCountsItTried(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    const other = await host.createProviderAsync("fake", "Other");
    await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { fallbacks: [new TeammateFallback(spare.id, "fake-small", "low"), new TeammateFallback(other.id, null, null)] }));
    await ReplySustainTests.fillWindow(host, chat, spare);
    host.adapter.limits.set(work.id, new UsageLimit(null));

    await ReplySustainTests.ask(host, chat, bob, "one");

    Assert.areEqual([spare.id, work.id, other.id].join(","), host.adapter.requests.map(t => t.provider?.id).join(","));
    Assert.areEqual(`${MessageStatus.Moved},${MessageStatus.Completed}`, (await ReplySustainTests.repliesAsync(host, chat)).filter(t => t.teammateId === bob.id).map(t => t.status).join(","));
  }

  @TestMethod
  public async skipsAnEntryWithNoRoomForTheHandoverWhenATurnMovesAtItsStart(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    const other = await host.createProviderAsync("fake", "Other");
    await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { fallbacks: [new TeammateFallback(spare.id, "fake-small", "low"), new TeammateFallback(other.id, null, null)] }));
    await ReplySustainTests.fillWindow(host, chat, spare);
    host.adapter.limits.set(work.id, new UsageLimit(new Date(ReplySustainTests.hour).toISOString()));
    await ReplySustainTests.ask(host, chat, bob, "one");

    await ReplySustainTests.ask(host, chat, bob, "two");

    const requests = host.adapter.requests;
    Assert.areEqual([spare.id, work.id, other.id, other.id].join(","), requests.map(t => t.provider?.id).join(","));
    Assert.isNotNull(requests.at(-1)?.resumeNativeSessionId ?? null);
  }

  @TestMethod
  public async namesAnEntrySkippedForWantOfRoomWhenNoEntryIsLeft(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    await ReplySustainTests.fillWindow(host, chat, spare);
    host.adapter.limits.set(work.id, new UsageLimit(null));

    await ReplySustainTests.ask(host, chat, bob, "one");

    Assert.areEqual([spare.id, work.id].join(","), host.adapter.requests.map(t => t.provider?.id).join(","));
    Assert.areEqual(ReplySustainTests.allOut("Work", [Resources.formatSustainEntryReset(ReplySustainTests.stopped("Work"), null, new Date(host.timer.now()), true),
      Resources.formatSustainEntryNoRoom(ReplySustainTests.stopped("Spare"))]), (await ReplySustainTests.errorsAsync(host, chat)).at(-1));
  }

  @TestMethod
  public async namesAnEntrySkippedAtATurnsStartAsHavingNoRoomWhenTheTurnThenStopsAtALimit(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    const other = await host.createProviderAsync("fake", "Other");
    await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { fallbacks: [new TeammateFallback(spare.id, "fake-small", "low"), new TeammateFallback(other.id, null, null)] }));
    await ReplySustainTests.fillWindow(host, chat, spare);
    const reset = new Date(ReplySustainTests.hour).toISOString();
    host.adapter.limits.set(work.id, new UsageLimit(reset));
    await ReplySustainTests.ask(host, chat, bob, "one");
    host.adapter.limits.set(other.id, new UsageLimit(null));

    await ReplySustainTests.ask(host, chat, bob, "two");

    const now = new Date(host.timer.now());
    Assert.areEqual([spare.id, work.id, other.id, other.id].join(","), host.adapter.requests.map(t => t.provider?.id).join(","));
    Assert.areEqual(ReplySustainTests.allOut("Other", [Resources.formatSustainEntryReset(ReplySustainTests.stopped("Work"), reset, now, true),
      Resources.formatSustainEntryNoRoom(ReplySustainTests.stopped("Spare")), Resources.formatSustainEntryReset(ReplySustainTests.stopped("Other"), null, now, false)]),
    (await ReplySustainTests.errorsAsync(host, chat)).at(-1));
  }

  @TestMethod
  public async sizesTheHandoverByTheWindowAnotherAccountOfTheSameKindReportedForTheModel(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    const extra = await host.createProviderAsync("fake", "Extra");
    const other = await host.createProviderAsync("fake", "Other");
    await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { fallbacks: [new TeammateFallback(extra.id, "fake-small", "low"), new TeammateFallback(other.id, null, null)] }));
    await ReplySustainTests.fillWindow(host, chat, spare);
    host.adapter.limits.set(work.id, new UsageLimit(null));

    await ReplySustainTests.ask(host, chat, bob, "one");

    Assert.areEqual([spare.id, work.id, other.id].join(","), host.adapter.requests.map(t => t.provider?.id).join(","));
  }

  @TestMethod
  public async sizesTheHandoverByTheWindowChosenForTheTeammateWhenTheModelReportedALargerOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, bob } = await ReplySustainTests.arrangeAsync(host, true);
    await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { contextWindow: 100_000 }, work.id));
    const pad = "p".repeat(100_000);
    host.adapter.usage = new ReplyUsage(10, 10, null, new ContextUsage(100, 1_000_000, null));
    for (const text of [`first ${pad}`, `second ${pad}`, `third ${pad}`])
      await ReplySustainTests.ask(host, chat, bob, text);
    host.adapter.limits.set(work.id, new UsageLimit(new Date(ReplySustainTests.hour).toISOString()));
    await ReplySustainTests.ask(host, chat, bob, "four");
    host.adapter.limits.delete(work.id);
    host.timer.jump(ReplySustainTests.hour + 1);
    await ReplySustainTests.takeBackAsync(host, bob);
    await ReplySustainTests.dropKeptAsync(host, work);

    await ReplySustainTests.ask(host, chat, bob, "five");

    const request = host.adapter.requests.at(-1);
    const prompt = request?.prompt ?? String.empty;
    Assert.areEqual(`${work.id}|100000|null`, `${request?.provider?.id}|${request?.requested.contextWindow}|${request?.resumeNativeSessionId ?? null}`);
    Assert.areEqual("true false true", ["first", "second", "third"].map(t => prompt.includes(`${t} ${pad}`)).join(" "));
    Assert.isTrue(Handover.bytesOf(prompt) <= Handover.budgetOf(100_000, [], []));
  }

  @TestMethod
  @TestData("the same model", 400_000, 400_000)
  @TestData("a model with that window", 400_000, 400_000)
  @TestData("a model with smaller windows", 400_000, 200_000)
  @TestData("a model with larger windows", 400_000, null)
  @TestData("a model without a choice", 400_000, null)
  @TestData("an unreadable list", 400_000, 400_000)
  @TestData("a partial list", 400_000, 400_000)
  @TestData("the same model", null, null)
  public async keepsTheTeammatesContextWindowOnAnotherAccountAndOnTheWayBack(entry: string, chosen: number | null, expected: number | null): Promise<void> {
    for (const way of ["limit", "everywhere", "chat"]) {
      await using host = await CoreHost.createAsync();
      const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
      const windows = new ProviderContextWindows([], 100_000, 1_000_000, false);
      const [smaller, larger] = [new ProviderContextWindows([], null, 200_000, false), new ProviderContextWindows([], 500_000, 1_000_000, false)];
      const there = entry === "the same model" ? "model-b" : "fake-small";
      host.adapter.models = ["model-b", "fake-small"];
      host.adapter.contextWindows = entry === "a model without a choice" ? { "model-b": windows }
        : { "model-b": windows, "fake-small": entry === "a model with smaller windows" ? smaller : entry === "a model with larger windows" ? larger : windows };
      host.adapter.listModelsPartial = entry === "a partial list";
      host.adapter.listModelsFailure = entry === "an unreadable list" ? new Error("Signed out") : null;
      const fallbacks = [new TeammateFallback(spare.id, there, "low")];
      await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { contextWindow: chosen, fallbacks }, work.id));
      await host.chats.addMemberAsync(new ChatMemberParams(chat.id, bob.id));

      if (way === "limit")
        host.adapter.limits.set(work.id, new UsageLimit(new Date(ReplySustainTests.hour).toISOString()));
      await ReplySustainTests.ask(host, chat, bob, "one");
      if (way !== "limit")
        await host.engine.moveTeammatesAsync(new TeammateMoveToParams([bob.id], way === "chat" ? chat.id : null, spare.id));
      await ReplySustainTests.ask(host, chat, bob, "two");
      const last = (await ReplySustainTests.repliesAsync(host, chat)).at(-1);
      host.adapter.limits.delete(work.id);
      host.timer.jump(ReplySustainTests.hour + 1);
      await host.engine.moveTeammatesAsync(new TeammateMoveToParams([bob.id], way === "chat" ? chat.id : null, work.id));
      await ReplySustainTests.ask(host, chat, bob, "three");

      const [first, away, back] = [`${work.id} model-b ${String(chosen)}`, `${spare.id} ${there} ${String(expected)}`, `${work.id} model-b ${String(chosen)}`];
      Assert.areEqual((way === "limit" ? [first, away, away, back] : [first, away, back]).join("|"),
        host.adapter.requests.map(t => `${String(t.provider?.id)} ${String(t.requested.model)} ${String(t.requested.contextWindow)}`).join("|"), way);
      Assert.areEqual(expected, last?.provenance?.requested.contextWindow ?? null, way);
    }
  }

  @TestMethod
  @TestData("another model with a smaller window", 200_000, null)
  @TestData("another model with that window", 400_000, null)
  @TestData("another model with a larger window", 1_000_000, 400_000)
  @TestData("another model that ran with a chosen window", 200_000, 400_000)
  @TestData("another model in a session it went on with", 200_000, 400_000)
  @TestData("the same model", 200_000, 400_000)
  @TestData("a model of that name of another provider", 200_000, null)
  public async neverGivesAnotherModelALargerContextWindowThanItsOwn(entry: string, reported: number, expected: number | null): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    const cloud = new FakeProviderAdapter("cloud");
    cloud.modeIds = ["look"];
    cloud.readOnlyModes = ["look"];
    host.registry.register(cloud);
    const isCloud = entry === "a model of that name of another provider";
    const provider = isCloud ? await host.createProviderAsync("cloud", "Cloud") : spare;
    const model = isCloud || entry === "the same model" ? "model-b" : "fake-small";
    const windows = new ProviderContextWindows([], 100_000, null, false);
    for (const adapter of [host.adapter, cloud]) {
      adapter.models = ["model-b", "fake-small"];
      adapter.contextWindows = { "model-b": windows, "fake-small": windows };
    }
    const requested = new RequestedSettings(provider.kind, model, null, null, null, false, entry === "another model that ran with a chosen window" ? reported : null);
    const provenance = new Provenance(provider.id, requested, new ObservedSettings(null, null, null, null), "earlier", entry === "another model in a session it went on with",
      null, null, new ReplyUsage(10, 10, null, new ContextUsage(5, reported, null)));
    await host.messages.insertAsync(new Message("earlier", (await host.createChatAsync()).id, 1, MessageAuthor.Provider, null, MessageStatus.Completed, [], provenance,
      "2026-01-01", "2026-01-01", "2026-01-01"));
    await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { contextWindow: 400_000, fallbacks: [new TeammateFallback(provider.id, model)] }, work.id));
    host.adapter.limits.set(work.id, new UsageLimit(new Date(ReplySustainTests.hour).toISOString()));

    await ReplySustainTests.ask(host, chat, bob, "one");

    const last = (await ReplySustainTests.repliesAsync(host, chat)).at(-1)?.provenance;
    Assert.areEqual(`${provider.id} ${model} ${String(expected)}`,
      `${String(last?.providerId)} ${String(last?.requested.model)} ${String(last?.requested.contextWindow)}`);
  }

  @TestMethod
  @TestData("fake-large", null, null)
  @TestData("model-b", 400_000, 400_000)
  @TestData(null, 400_000, 400_000)
  public async leavesAModelPickedForOneChatItsOwnContextWindowOnEveryAccount(model: string | null, atHome: number | null, away: number | null): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    const windows = new ProviderContextWindows([], 100_000, 1_000_000, false);
    host.adapter.models = ["model-b", "fake-small", "fake-large"];
    host.adapter.contextWindows = { "model-b": windows, "fake-small": windows, "fake-large": windows };
    await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { contextWindow: 400_000 }, work.id));
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, bob.id));
    await host.engine.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, bob.id, new ChatMemberSettings(model, "high")));
    host.adapter.limits.set(work.id, new UsageLimit(new Date(ReplySustainTests.hour).toISOString()));

    await ReplySustainTests.ask(host, chat, bob, "one");

    Assert.areEqual([`${work.id} ${model ?? "model-b"} ${String(atHome)}`, `${spare.id} ${model ?? "fake-small"} ${String(away)}`].join("|"),
      host.adapter.requests.map(t => `${String(t.provider?.id)} ${String(t.requested.model)} ${String(t.requested.contextWindow)}`).join("|"));
  }

  @TestMethod
  @TestData(null, 400_000)
  @TestData("fake-small", null)
  public async takesTheTeammatesContextWindowWhenAChatOnAnotherProviderFallsBackToItsAccount(model: string | null, expected: number | null): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    const third = await host.createProviderAsync("fake", "Third");
    host.adapter.models = ["model-b", "fake-small"];
    const windows = new ProviderContextWindows([], 100_000, 1_000_000, false);
    host.adapter.contextWindows = { "model-b": windows, "fake-small": windows };
    await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { contextWindow: 400_000 }, work.id));
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, bob.id));
    await host.engine.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, bob.id, new ChatMemberSettings(model, null, null, third.id)));
    host.adapter.limits.set(third.id, new UsageLimit(new Date(ReplySustainTests.hour).toISOString()));
    host.adapter.limits.set(spare.id, new UsageLimit(new Date(ReplySustainTests.hour).toISOString()));

    await ReplySustainTests.ask(host, chat, bob, "one");

    Assert.areEqual([`${third.id} null`, `${work.id} ${String(expected)}`].join("|"),
      host.adapter.requests.map(t => `${String(t.provider?.id)} ${String(t.requested.contextWindow)}`).join("|"));
  }

  @TestMethod
  public async sizesTheHandoverToAnotherAccountByTheWindowTheReplyGetsThere(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    host.adapter.models = ["model-b", "fake-small"];
    host.adapter.contextWindows = { "fake-small": new ProviderContextWindows([], null, null, false) };
    await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { contextWindow: 100_000 }, work.id));
    const pad = "p".repeat(100_000);
    host.adapter.usage = new ReplyUsage(10, 10, null, new ContextUsage(100, 1_000_000, null));
    for (const text of [`first ${pad}`, `second ${pad}`, `third ${pad}`])
      await ReplySustainTests.ask(host, chat, bob, text);
    host.adapter.limits.set(work.id, new UsageLimit(null));

    await ReplySustainTests.ask(host, chat, bob, "four");

    const request = host.adapter.requests.at(-1);
    const prompt = request?.prompt ?? String.empty;
    Assert.areEqual(`${spare.id} 100000`, `${String(request?.provider?.id)} ${String(request?.requested.contextWindow)}`);
    Assert.areEqual("false true", ["second", "third"].map(t => prompt.includes(`${t} ${pad}`)).join(" "));
    Assert.isTrue(Handover.bytesOf(prompt) <= Handover.budgetOf(100_000, [], []));
  }

  @TestMethod
  public async findsNoRoomOnAnotherAccountWhenTheTeammatesChosenWindowIsTooSmallThere(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, bob } = await ReplySustainTests.arrangeAsync(host, true);
    host.adapter.contextWindows = { "fake-small": new ProviderContextWindows([], null, null, false) };
    await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { contextWindow: Resources.handoverProviderRoomTokens }, work.id));
    host.adapter.limits.set(work.id, new UsageLimit(null));

    await ReplySustainTests.ask(host, chat, bob, "one");

    Assert.areEqual(work.id, host.adapter.requests.map(t => t.provider?.id).join(","));
    const error = (await ReplySustainTests.errorsAsync(host, chat)).at(-1);
    Assert.isTrue(error?.includes(Resources.formatSustainEntryNoRoom(ReplySustainTests.stopped("Spare"))) === true, error);
  }

  @TestMethod
  public async findsNoRoomOnTheTeammatesOwnAccountWhenItsChosenWindowIsTooSmall(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { contextWindow: Resources.handoverProviderRoomTokens }, work.id));
    host.adapter.limits.set(work.id, new UsageLimit(new Date(ReplySustainTests.hour).toISOString()));
    await ReplySustainTests.ask(host, chat, bob, "one");
    host.adapter.limits.delete(work.id);
    host.timer.jump(ReplySustainTests.hour + 1);
    host.adapter.limits.set(spare.id, new UsageLimit(null));

    await ReplySustainTests.ask(host, chat, bob, "two");

    Assert.areEqual([work.id, spare.id, spare.id].join(","), host.adapter.requests.map(t => t.provider?.id).join(","));
    const error = (await ReplySustainTests.errorsAsync(host, chat)).at(-1);
    Assert.isTrue(error?.includes(Resources.formatSustainEntryNoRoom(ReplySustainTests.stopped("Work"))) === true, error);
  }

  @TestMethod
  public async handsOverTheLeftSessionsCompactionSummaryInPlaceOfTheChatItSummarizes(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    const reads: string[] = [];
    host.adapter.readCompaction = (provider, session): Promise<string | null> => {
      reads.push(`${provider?.id}|${session}`);
      return Promise.resolve("The work so far.");
    };
    await ReplySustainTests.ask(host, chat, bob, "first-ask");
    host.adapter.runsIsolated();
    await ReplySustainTests.ask(host, chat, bob, "summarized-ask");
    host.adapter.extraDetails = [new TurnDetail(DetailKind.Note, "Context compacted", { [Resources.compactionField]: true }, "compact-1")];
    await ReplySustainTests.ask(host, chat, bob, "compacting-ask");
    host.adapter.extraDetails = [];
    await ReplySustainTests.ask(host, chat, bob, "kept-ask");
    host.adapter.limits.set(work.id, new UsageLimit(null));

    await ReplySustainTests.ask(host, chat, bob, "limit-ask");

    const request = host.adapter.requests.at(-1);
    const prompt = request?.prompt ?? String.empty;
    const listed = await host.messages.listAsync(new MessageListParams(chat.id, null));
    const first = listed.findIndex(t => t.details.some(d => d.text.includes("first-ask")));
    const compacting = listed.find(t => t.details.some(d => d.text.includes("compacting-ask")));
    const range = Resources.formatHandoverRange(listed[first + 1]?.sequence ?? 0, compacting?.sequence ?? 0);
    Assert.areEqual(spare.id, request?.provider?.id);
    Assert.isTrue(reads.length > 0 && reads.every(t => t === `${work.id}|session-1`));
    Assert.areEqual(0, host.adapter.requests.filter(t => t.isolated).length);
    Assert.isTrue(prompt.includes(Resources.formatHandoverSummary("The work so far.")));
    Assert.isTrue(prompt.includes("first-ask") && prompt.includes("kept-ask") && prompt.includes("limit-ask"));
    Assert.isFalse(prompt.includes("summarized-ask") || prompt.includes("compacting-ask"));
    Assert.isTrue(prompt.includes(Resources.formatHandoverLeftOut([range], chat.id)));
    Assert.isTrue(prompt.indexOf("first-ask") < prompt.indexOf("The work so far.") && prompt.indexOf("The work so far.") < prompt.indexOf("kept-ask"));
    const note = ReplySustainTests.objectOf((await ReplySustainTests.sustainDetailsAsync(host, chat)).at(-1)?.payload ?? null);
    const carried = note[Resources.sustainCarriedField];
    Assert.isTrue(Array.isArray(carried)
      && carried.includes(Resources.formatHandoverCarriedSummary("Fake provider", true, listed[first + 1]?.sequence ?? 0, compacting?.sequence ?? 0)));
    Assert.isFalse(Array.isArray(carried) && carried.some(t => String(t).startsWith("Left out")));
    Assert.isTrue(Object.isUndefined(note[Resources.sustainReadsField]));
  }

  @TestMethod
  public async handsOverTheChatFromItsBeginningAndLogsWhyWhenNeitherTheSessionsSummaryNorTeamRunsOwnCanBeHad(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    const failure = new Error("unreadable");
    const refused = new TypeError("refused");
    host.adapter.readCompaction = (): Promise<string | null> => Promise.reject(failure);
    host.adapter.holdTurn = (request): Promise<void> => request.isolated ? Promise.reject(refused) : Promise.resolve();
    await ReplySustainTests.ask(host, chat, bob, "first-ask");
    host.adapter.runsIsolated();
    host.adapter.extraDetails = [new TurnDetail(DetailKind.Note, "Context compacted", { [Resources.compactionField]: true }, "compact-1")];
    await ReplySustainTests.ask(host, chat, bob, "compacting-ask");
    host.adapter.extraDetails = [];
    host.adapter.limits.set(work.id, new UsageLimit(null));

    await ReplySustainTests.ask(host, chat, bob, "limit-ask");

    const prompt = host.adapter.requests.at(-1)?.prompt ?? String.empty;
    Assert.isTrue(prompt.includes("first-ask") && prompt.includes("compacting-ask"));
    Assert.isFalse(prompt.includes(Resources.formatHandoverSummary(String.empty)));
    Assert.isTrue(host.log.lines.includes(Resources.formatCompactionUnread(work.id, Resources.formatFailureKind(failure))));
    Assert.isTrue(host.log.lines.includes(Resources.formatOwnSummaryFailed(spare.id, Resources.formatFailureKind(refused))));
  }

  @TestMethod
  public async handsOverTheWholeChatWhenTeamRunsOwnSummaryRunsOutOfTime(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    let held = (): void => undefined;
    const holding = new Promise<void>(resolve => {
      held = resolve;
    });
    host.adapter.holdTurn = (request, signal): Promise<void> => {
      if (!request.isolated)
        return Promise.resolve();
      held();
      return new Promise(resolve => signal.addEventListener("abort", () => resolve(), { once: true }));
    };
    await ReplySustainTests.ask(host, chat, bob, "first-ask");
    host.adapter.runsIsolated();
    host.adapter.extraDetails = [new TurnDetail(DetailKind.Note, "Context compacted", { [Resources.compactionField]: true }, "compact-1")];
    await ReplySustainTests.ask(host, chat, bob, "compacting-ask");
    host.adapter.extraDetails = [];
    host.adapter.limits.set(work.id, new UsageLimit(null));

    const asking = ReplySustainTests.ask(host, chat, bob, "limit-ask");
    await holding;
    const waiting = (await ReplySustainTests.repliesAsync(host, chat)).at(-1)?.details.map(t => t.kind).join(",");
    host.timer.advance(Resources.ownSummaryTimeout - 1);
    const early = host.adapter.requests.length;
    host.timer.advance(1);
    await asking;

    const prompt = host.adapter.requests.at(-1)?.prompt ?? String.empty;
    const asked = host.adapter.requests.filter(t => t.isolated);
    Assert.areEqual(`${early + 1}|1|${spare.id}`, `${host.adapter.requests.length}|${asked.length}|${asked[0]?.provider?.id}`);
    Assert.isTrue(prompt.includes("first-ask") && prompt.includes("compacting-ask"));
    Assert.isTrue(host.log.lines.includes(Resources.formatOwnSummaryFailed(spare.id, Resources.formatFailureKind(new OwnSummaryUnansweredException(TurnOutcome.Failed)))));
    const notes = (await ReplySustainTests.repliesAsync(host, chat)).at(-1)?.details.filter(t => t.kind === DetailKind.Note) ?? [];
    Assert.areEqual(`${DetailKind.Note}|1`, `${waiting}|${notes.length}`);
    Assert.isTrue(JSON.stringify(notes[0]?.payload).includes(Resources.sustainHandoverField));
  }

  @TestMethod
  public async keepsTheAccountThePersonChoosesWhileAReplyInAnotherChatBuildsItsHandover(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    const other = await host.createChatAsync(await host.openProjectAsync("beta"));
    const reading = Promise.withResolvers<void>();
    const summary = Promise.withResolvers<string | null>();
    host.adapter.readCompaction = (): Promise<string | null> => {
      reading.resolve();
      return summary.promise;
    };
    host.adapter.extraDetails = [new TurnDetail(DetailKind.Note, "Context compacted", { [Resources.compactionField]: true }, "compact-1")];
    await ReplySustainTests.ask(host, other, bob, "one");
    host.adapter.extraDetails = [];
    host.adapter.limits.set(work.id, new UsageLimit(new Date(ReplySustainTests.hour).toISOString()));
    await ReplySustainTests.ask(host, chat, bob, "two");
    host.adapter.limits.delete(work.id);
    host.timer.jump(ReplySustainTests.hour + 1);

    const asking = ReplySustainTests.ask(host, other, bob, "three");
    await reading.promise;
    await ReplySustainTests.takeBackAsync(host, bob);
    summary.resolve("The work so far.");
    await asking;
    await ReplySustainTests.ask(host, chat, bob, "four");

    Assert.areEqual([work.id, work.id, spare.id, spare.id, work.id].join(","), host.adapter.requests.map(t => t.provider?.id).join(","));
    Assert.areEqual(work.id, (await host.teammates.findAsync(bob.id))?.worksOn?.providerId);
  }

  @TestMethod
  public async usesTheEntrysModelWhenTheChatsOwnOneCountsAgainstTheLimitThatIsUsedUp(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.models = ["gemini-neon", "claude-opus"];
    host.adapter.effortLevels = ["low", "high"];
    const { chat, work, gemini } = await ReplySustainTests.arrangePoolsAsync(host);
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, gemini.id));
    await host.engine.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, gemini.id, new ChatMemberSettings("gemini-neon", "high")));
    host.adapter.limits.set(work.id, new UsageLimit(new Date(ReplySustainTests.hour).toISOString()));

    await ReplySustainTests.ask(host, chat, gemini, "one");

    Assert.areEqual("gemini-neon high|claude-opus low", host.adapter.requests.map(t => `${String(t.requested.model)} ${String(t.requested.effort)}`).join("|"));
  }

  @TestMethod
  public async startsNoContinuationWhenTheChatIsStoppedWhileItsHandoverIsBuilt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, bob } = await ReplySustainTests.arrangeAsync(host, true);
    const reading = Promise.withResolvers<void>();
    const summary = Promise.withResolvers<string | null>();
    host.adapter.readCompaction = (): Promise<string | null> => {
      reading.resolve();
      return summary.promise;
    };
    await ReplySustainTests.ask(host, chat, bob, "first-ask");
    host.adapter.extraDetails = [new TurnDetail(DetailKind.Note, "Context compacted", { [Resources.compactionField]: true }, "compact-1")];
    host.adapter.limits.set(work.id, new UsageLimit(null));

    const asking = ReplySustainTests.ask(host, chat, bob, "limit-ask");
    await reading.promise;
    const stopping = host.engine.cancelChatAsync(new ChatIdParams(chat.id));
    summary.resolve("The work so far.");
    await asking;
    await stopping;

    Assert.areEqual([work.id, work.id].join(","), host.adapter.requests.map(t => t.provider?.id).join(","));
    Assert.areEqual([MessageStatus.Completed, MessageStatus.Cancelled].join(","), (await ReplySustainTests.repliesAsync(host, chat)).map(t => t.status).join(","));
  }

  @TestMethod
  public async startsNoContinuationWhenTheChatIsStoppedWhileItsHandoverWaitsForASavedSecret(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, bob } = await ReplySustainTests.arrangeAsync(host, true);
    const reading = Promise.withResolvers<void>();
    host.adapter.readCompaction = (_provider, _session, wait): Promise<string | null> => {
      reading.resolve();
      return ReplySustainTests.waitAsync(wait);
    };
    await ReplySustainTests.ask(host, chat, bob, "first-ask");
    host.adapter.extraDetails = [new TurnDetail(DetailKind.Note, "Context compacted", { [Resources.compactionField]: true }, "compact-1")];
    host.adapter.limits.set(work.id, new UsageLimit(null));

    const asking = ReplySustainTests.ask(host, chat, bob, "limit-ask");
    await reading.promise;
    await host.engine.cancelChatAsync(new ChatIdParams(chat.id));
    await asking;

    Assert.areEqual([MessageStatus.Completed, MessageStatus.Cancelled].join(","), (await ReplySustainTests.repliesAsync(host, chat)).map(t => t.status).join(","));
  }

  @TestMethod
  public async saysThatAMovedReplyWaitsForASavedSecretAsItReadsTheSessionsSummaryAndEndsItAtAStopWithoutAskingForOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, bob } = await ReplySustainTests.arrangeAsync(host, true);
    const reading = Promise.withResolvers<void>();
    host.adapter.readCompaction = async (_provider, _session, wait): Promise<string | null> => {
      if ((await ReplySustainTests.repliesAsync(host, chat)).slice(-1).some(t => ReplySustainTests.isAtLimit(t)))
        return null;
      const read = ReplySustainTests.waitAsync(wait);
      reading.resolve();
      return read;
    };
    await ReplySustainTests.compactedAsync(host, chat, bob);
    host.adapter.limits.set(work.id, new UsageLimit(null));

    const asking = ReplySustainTests.ask(host, chat, bob, "limit-ask");
    await reading.promise;
    host.timer.advance(Resources.secretWaitDelay);
    await host.until("the note", async () => ReplySustainTests.waitNotesOf((await ReplySustainTests.repliesAsync(host, chat)).at(-1)) === 1);
    await host.engine.cancelChatAsync(new ChatIdParams(chat.id));
    await asking;

    Assert.areEqual(`${MessageStatus.Cancelled}|0`,
      `${(await ReplySustainTests.repliesAsync(host, chat)).at(-1)?.status}|${host.adapter.requests.filter(t => t.isolated).length}`);
  }

  @TestMethod
  public async saysThatAMovedReplyWaitsForASavedSecretAsItsSummaryIsWrittenAndAsksForTheSummaryAgainAfterAStop(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, bob } = await ReplySustainTests.arrangeAsync(host, true);
    host.adapter.readCompaction = (): Promise<string | null> => Promise.resolve(null);
    await ReplySustainTests.compactedAsync(host, chat, bob);
    host.adapter.limits.set(work.id, new UsageLimit(new Date(ReplySustainTests.hour).toISOString()));
    let asked = Promise.withResolvers<void>();
    let held = Promise.withResolvers<string | null>();
    host.adapter.askIsolated = async (_request, listener): Promise<TurnResult> => {
      const read = listener.secretWait?.awaitAsync(held.promise) ?? held.promise;
      asked.resolve();
      const text = await read;
      await listener.onDetailAsync(new TurnDetail(DetailKind.Text, String(text), null, null));
      return new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null);
    };
    const sayAsync = async (): Promise<void> => {
      await asked.promise;
      host.timer.advance(Resources.secretWaitDelay);
      await host.until("the note", async () => ReplySustainTests.waitNotesOf((await ReplySustainTests.repliesAsync(host, chat)).at(-1)) === 1);
    };

    const stopping = ReplySustainTests.ask(host, chat, bob, "limit-ask");
    await sayAsync();
    await host.engine.cancelChatAsync(new ChatIdParams(chat.id));
    await stopping;
    const stopped = (await ReplySustainTests.repliesAsync(host, chat)).at(-1);
    asked = Promise.withResolvers<void>();
    held = Promise.withResolvers<string | null>();
    const asking = ReplySustainTests.ask(host, chat, bob, "next-ask");
    await sayAsync();
    held.resolve("The work so far.");
    await asking;

    const reply = (await ReplySustainTests.repliesAsync(host, chat)).at(-1);
    const moved = reply?.details.filter(t => JSON.stringify(t.payload).includes(`"source":"${Resources.sustainSource}"`)) ?? [];
    Assert.areEqual(`${MessageStatus.Cancelled}|${MessageStatus.Completed}|1|1`,
      `${stopped?.status}|${reply?.status}|${moved.length}|${ReplySustainTests.waitNotesOf(reply)}`);
    Assert.isTrue(JSON.stringify(moved[0]?.payload).includes(Resources.sustainHandoverField));
    Assert.isTrue(host.adapter.requests.at(-1)?.prompt.includes(Resources.formatHandoverSummary("The work so far.")) ?? false);
    Assert.isFalse(host.log.lines.some(t => t.includes("OwnSummaryUnansweredException")));
  }

  @TestMethod
  public async asksBeforeAHandOffMovesToAFallbackThatMustSummarizeTheChatAndSendsNothingWhenDenied(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, bob } = await ReplySustainTests.arrangeAsync(host, false);
    host.adapter.modeIds = ["ask", "bypass"];
    host.adapter.asksBeforeEditsModes = ["ask"];
    host.adapter.unrestrictedModes = ["bypass"];
    const third = await host.createProviderAsync("fake", "Third");
    const alice = await host.teammates.createAsync(new TeammateCreateParams("Alice", "Review", third.id, Harness.Provider, null, null));
    for (const [teammate, mode] of [[alice, "ask"], [bob, "bypass"]] as const) {
      await host.chats.addMemberAsync(new ChatMemberParams(chat.id, teammate.id));
      await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, teammate.id, mode));
    }
    host.adapter.readCompaction = (): Promise<string | null> => Promise.resolve(null);
    await ReplySustainTests.ask(host, chat, bob, "first-ask");
    host.adapter.runsIsolated();
    host.adapter.extraDetails = [new TurnDetail(DetailKind.Note, "Context compacted", { [Resources.compactionField]: true }, "compact-1")];
    await ReplySustainTests.ask(host, chat, bob, "compacting-ask");
    host.adapter.extraDetails = [];
    host.adapter.limits.set(work.id, new UsageLimit(new Date(ReplySustainTests.hour).toISOString()));
    await ReplySustainTests.ask(host, chat, bob, "limit-ask");
    await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { sustain: true }));
    host.adapter.turnTexts = Array.from<readonly string[]>({ length: host.adapter.requests.length }).fill([]).concat([["@Bob go on"]]);

    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice go", null, null, [], [alice.id]));
    await host.until("the hand-off's card", async () => (await ReplySustainTests.cardsAsync(host, chat, bob)).length === 1, host.runs());
    const [card] = await ReplySustainTests.cardsAsync(host, chat, bob);
    Assert.isDefined(card);
    Assert.areEqual(0, host.adapter.requests.filter(t => t.isolated).length);
    await host.engine.decideAsync(new ApprovalDecideParams(card.id, Resources.denyOptionId));
    await host.engine.waitForIdle();

    Assert.areEqual(0, host.adapter.requests.filter(t => t.isolated).length);
    Assert.isFalse(host.adapter.requests.some(t => t.prompt.includes("go on")));
  }

  @TestMethod
  public async writesTeamRunsOwnSummaryOnTheEntryWhenTheSessionHasNoneAndReusesItForTheMoveBack(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    host.adapter.readCompaction = (): Promise<string | null> => Promise.resolve(null);
    await ReplySustainTests.ask(host, chat, bob, "first-ask");
    host.adapter.runsIsolated();
    await ReplySustainTests.ask(host, chat, bob, "summarized-ask");
    host.adapter.extraDetails = [new TurnDetail(DetailKind.Note, "Context compacted", { [Resources.compactionField]: true }, "compact-1")];
    await ReplySustainTests.ask(host, chat, bob, "compacting-ask");
    host.adapter.extraDetails = [];
    await ReplySustainTests.ask(host, chat, bob, "kept-ask");
    host.adapter.limits.set(work.id, new UsageLimit(new Date(ReplySustainTests.hour).toISOString()));
    host.adapter.detailTexts = ["The work so far."];
    await new InstructionsService(host.context, host.events).editAsync(new InstructionEditParams(InstructionKey.RoleNone, "You have no role here."));
    await ReplySustainTests.ask(host, chat, bob, "limit-ask");
    host.adapter.limits.delete(work.id);
    host.timer.jump(ReplySustainTests.hour + 1);
    await ReplySustainTests.takeBackAsync(host, bob);

    await ReplySustainTests.dropKeptAsync(host, work);
    await ReplySustainTests.ask(host, chat, bob, "back-ask");

    const requests = host.adapter.requests;
    const asked = requests.filter(t => t.isolated);
    const continued = requests[requests.findIndex(t => t.isolated) + 1]?.prompt ?? String.empty;
    const back = requests.at(-1);
    const summary = Resources.formatHandoverSummary("The work so far.");
    const countAsync = async (): Promise<number> => (await host.context.database.connection.queryAsync(new SqlQuery("SELECT COUNT(*) AS n FROM handoverSummaries", [])))[0]?.readInteger("n") ?? -1;
    Assert.areEqual(`1|${spare.id}|${work.id}`, `${asked.length}|${asked[0]?.provider?.id}|${back?.provider?.id}`);
    Assert.areEqual("null|You have no role here.", `${asked[0]?.instructions}|${asked[0]?.instructionEdits.get(InstructionKey.RoleNone)}`);
    Assert.isTrue((asked[0]?.prompt ?? String.empty).startsWith(Resources.formatOwnSummaryPrompt(String.empty)));
    Assert.isTrue(["first-ask", "summarized-ask", "compacting-ask"].every(t => asked[0]?.prompt.includes(t)));
    Assert.isFalse((asked[0]?.prompt ?? String.empty).includes("kept-ask"));
    Assert.isTrue(continued.includes(summary) && continued.includes("kept-ask") && !continued.includes("summarized-ask"));
    Assert.isTrue((back?.prompt ?? String.empty).includes(summary));
    Assert.areEqual("true,true", (await ReplySustainTests.sustainDetailsAsync(host, chat)).slice(-2)
      .map(t => ReplySustainTests.objectOf(t.payload)[Resources.sustainCarriedField])
      .map(t => Array.isArray(t) && t.some(line => String(line).startsWith("Fake provider's handover summary, covering messages "))).join(","));
    Assert.areEqual(1, await countAsync());
    await host.chats.deleteAsync(new ChatIdParams(chat.id));
    Assert.areEqual(0, await countAsync());
  }

  @TestMethod
  public async namesAKeptSummaryByTheKindThatWroteItAndLeavesItsMessagesOutWhenThatKindIsUnknown(): Promise<void> {
    const backs: string[] = [];
    for (const kind of [undefined, null, "gone"]) {
      await using host = await CoreHost.createAsync();
      const { chat, work, bob } = await ReplySustainTests.arrangeAsync(host, true);
      host.adapter.readCompaction = (): Promise<string | null> => Promise.resolve(null);
      await ReplySustainTests.ask(host, chat, bob, "first-ask");
      host.adapter.runsIsolated();
      await ReplySustainTests.ask(host, chat, bob, "summarized-ask");
      host.adapter.extraDetails = [new TurnDetail(DetailKind.Note, "Context compacted", { [Resources.compactionField]: true }, "compact-1")];
      await ReplySustainTests.ask(host, chat, bob, "compacting-ask");
      host.adapter.extraDetails = [];
      await ReplySustainTests.ask(host, chat, bob, "kept-ask");
      host.adapter.limits.set(work.id, new UsageLimit(new Date(ReplySustainTests.hour).toISOString()));
      host.adapter.detailTexts = ["The work so far."];
      await ReplySustainTests.ask(host, chat, bob, "limit-ask");
      host.adapter.limits.delete(work.id);
      host.timer.jump(ReplySustainTests.hour + 1);
      await ReplySustainTests.takeBackAsync(host, bob);
      if (!Object.isUndefined(kind))
        await host.context.database.connection.executeAsync(new SqlQuery("UPDATE handoverSummaries SET kind = ?", [kind]));

      await ReplySustainTests.dropKeptAsync(host, work);
      await ReplySustainTests.ask(host, chat, bob, "back-ask");

      const note = ReplySustainTests.objectOf((await ReplySustainTests.sustainDetailsAsync(host, chat)).at(-1)?.payload ?? null);
      const carried = note[Resources.sustainCarriedField];
      const lines = (Array.isArray(carried) ? carried : []).map(t => String(t));
      backs.push([lines.some(t => t.startsWith("Fake provider's handover summary, covering messages ")), lines.some(t => t.startsWith("Left out: messages ")),
        Object.isString(note[Resources.sustainReadsField])].join(","));
    }

    Assert.areEqual(["true,false,false", "false,true,true", "false,true,true"].join("/"), backs.join("/"));
  }

  @TestMethod
  public async takesTheSummaryOfACompactionInTheTurnThatHitsTheLimit(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, bob } = await ReplySustainTests.arrangeAsync(host, true);
    host.adapter.readCompaction = (): Promise<string | null> => Promise.resolve("The work so far.");
    await ReplySustainTests.ask(host, chat, bob, "first-ask");
    await ReplySustainTests.ask(host, chat, bob, "summarized-ask");
    host.adapter.extraDetails = [new TurnDetail(DetailKind.Note, "Context compacted", { [Resources.compactionField]: true }, "compact-1")];
    host.adapter.limits.set(work.id, new UsageLimit(null));

    await ReplySustainTests.ask(host, chat, bob, "limit-ask");

    const prompt = host.adapter.requests.at(-1)?.prompt ?? String.empty;
    Assert.isTrue(prompt.includes(Resources.formatHandoverSummary("The work so far.")) && prompt.includes("first-ask") && prompt.includes("limit-ask"));
    Assert.isFalse(prompt.includes("summarized-ask"));
  }

  @TestMethod
  public async readsNoSessionSummaryForAMoveFromAChatWithoutACompaction(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    let reads = 0;
    host.adapter.readCompaction = (): Promise<string | null> => Promise.resolve(String(++reads));
    await ReplySustainTests.ask(host, chat, bob, "first-ask");
    host.adapter.runsIsolated();
    host.adapter.limits.set(work.id, new UsageLimit(null));

    await ReplySustainTests.ask(host, chat, bob, "limit-ask");

    Assert.areEqual(`${spare.id}|0|0`, `${host.adapter.requests.at(-1)?.provider?.id}|${reads}|${host.adapter.requests.filter(t => t.isolated).length}`);
  }

  @TestMethod
  public async readsNoCompactionWhenTheSessionLeftIsOnAnAccountSinceRemoved(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    const reads: string[] = [];
    host.adapter.readCompaction = (provider): Promise<string | null> => {
      reads.push(provider?.id ?? String.empty);
      return Promise.resolve("The work so far.");
    };
    host.adapter.limits.set(work.id, new UsageLimit(new Date(ReplySustainTests.hour).toISOString()));
    host.adapter.extraDetails = [new TurnDetail(DetailKind.Note, "Context compacted", { [Resources.compactionField]: true }, "compact-1")];
    await ReplySustainTests.ask(host, chat, bob, "one");
    host.adapter.extraDetails = [];
    host.adapter.limits.delete(work.id);
    reads.length = 0;
    await host.providers.deleteAsync(new ProviderIdParams(spare.id));
    host.timer.jump(ReplySustainTests.hour + 1);
    await ReplySustainTests.dropKeptAsync(host, work);

    await ReplySustainTests.ask(host, chat, bob, "two");

    Assert.areEqual(`${work.id}|0`, `${host.adapter.requests.at(-1)?.provider?.id}|${reads.length}`);
  }

  @TestMethod
  public async namesTheAccountInUseBeforeASendOnceItsOwnOneIsDeleted(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, bob } = await ReplySustainTests.arrangeAsync(host, true);
    host.adapter.limits.set(work.id, new UsageLimit(null));
    await ReplySustainTests.ask(host, chat, bob, "one");
    await host.engine.deleteProviderAsync(new ProviderIdParams(work.id));

    const asked = await host.engine.describeSendAsync(new MessageSendParams(chat.id, "@Bob two", null, null, [], [bob.id]));

    Assert.areEqual("Bob|true", `${asked?.starts}|${asked?.responders.includes("Spare")}`);
  }

  @TestMethod
  public async readsNoCompactionWhenTheTeammateHoldsNoSessionAnyMore(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    let reads = 0;
    host.adapter.readCompaction = (): Promise<string | null> => Promise.resolve(String(++reads));
    host.adapter.limits.set(work.id, new UsageLimit(new Date(ReplySustainTests.hour).toISOString()));
    host.adapter.extraDetails = [new TurnDetail(DetailKind.Note, "Context compacted", { [Resources.compactionField]: true }, "compact-1")];
    await ReplySustainTests.ask(host, chat, bob, "one");
    host.adapter.extraDetails = [];
    host.adapter.limits.delete(work.id);
    reads = 0;
    await host.chats.setMemberSessionAsync(new ChatMemberParams(chat.id, bob.id), null, false);

    await ReplySustainTests.ask(host, chat, bob, "two");

    const request = host.adapter.requests.at(-1);
    Assert.areEqual(`${spare.id}|0`, `${request?.provider?.id}|${reads}`);
    Assert.isTrue((request?.prompt ?? String.empty).includes("one"));
  }

  @TestMethod
  public async writesTeamRunsOwnSummaryWhenTheLeftProviderHasNoCompactionReader(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    await ReplySustainTests.ask(host, chat, bob, "first-ask");
    host.adapter.runsIsolated();
    await ReplySustainTests.ask(host, chat, bob, "summarized-ask");
    host.adapter.extraDetails = [new TurnDetail(DetailKind.Note, "Context compacted", { [Resources.compactionField]: true }, "compact-1")];
    await ReplySustainTests.ask(host, chat, bob, "compacting-ask");
    host.adapter.extraDetails = [];
    host.adapter.limits.set(work.id, new UsageLimit(null));
    host.adapter.detailTexts = ["The work so far."];

    await ReplySustainTests.ask(host, chat, bob, "limit-ask");

    const request = host.adapter.requests.at(-1);
    const prompt = request?.prompt ?? String.empty;
    const asked = host.adapter.requests.filter(t => t.isolated);
    Assert.areEqual(`1|${spare.id}|${spare.id}`, `${asked.length}|${asked[0]?.provider?.id}|${request?.provider?.id}`);
    Assert.isTrue(prompt.includes(Resources.formatHandoverSummary("The work so far.")) && prompt.includes("first-ask") && prompt.includes("limit-ask"));
    Assert.isFalse(prompt.includes("summarized-ask"));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async handsOverTheWholeChatWithoutASummaryOrALogWhereTheTargetRunsNoIsolatedTurn(refused: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    host.adapter.readCompaction = (): Promise<string | null> => Promise.resolve(null);
    await ReplySustainTests.ask(host, chat, bob, "first-ask");
    host.adapter.extraDetails = [new TurnDetail(DetailKind.Note, "Context compacted", { [Resources.compactionField]: true }, "compact-1")];
    await ReplySustainTests.ask(host, chat, bob, "compacting-ask");
    host.adapter.extraDetails = [];
    let attempts = 0;
    if (refused)
      host.adapter.askIsolated = async () => {
        attempts++;
        return null;
      };
    host.adapter.limits.set(work.id, new UsageLimit(null));

    await ReplySustainTests.ask(host, chat, bob, "limit-ask");

    Assert.areEqual(refused ? 1 : 0, attempts);
    const request = host.adapter.requests.at(-1);
    const prompt = request?.prompt ?? String.empty;
    Assert.areEqual(`${spare.id}|0`, `${request?.provider?.id}|${host.adapter.requests.filter(t => t.isolated).length}`);
    Assert.isTrue(prompt.includes("first-ask") && prompt.includes("compacting-ask") && prompt.includes("limit-ask"));
    const [failed = String.empty] = Resources.formatOwnSummaryFailed(spare.id, String.empty).split("()");
    Assert.isFalse(host.log.lines.some(t => t.startsWith(failed)));
  }

  @TestMethod
  public async asksNoSummaryAgainFromAPointWhoseSummaryFailed(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    const refused = new TypeError("refused");
    host.adapter.readCompaction = (): Promise<string | null> => Promise.resolve(null);
    host.adapter.holdTurn = (request): Promise<void> => request.isolated ? Promise.reject(refused) : Promise.resolve();
    await ReplySustainTests.ask(host, chat, bob, "first-ask");
    host.adapter.runsIsolated();
    host.adapter.extraDetails = [new TurnDetail(DetailKind.Note, "Context compacted", { [Resources.compactionField]: true }, "compact-1")];
    await ReplySustainTests.ask(host, chat, bob, "compacting-ask");
    host.adapter.extraDetails = [];
    host.adapter.limits.set(work.id, new UsageLimit(new Date(ReplySustainTests.hour).toISOString()));
    await ReplySustainTests.ask(host, chat, bob, "limit-ask");
    host.adapter.limits.delete(work.id);
    host.timer.jump(ReplySustainTests.hour + 1);
    await ReplySustainTests.takeBackAsync(host, bob);

    await ReplySustainTests.dropKeptAsync(host, work);
    await ReplySustainTests.ask(host, chat, bob, "back-ask");

    const back = host.adapter.requests.at(-1);
    const failed = Resources.formatOwnSummaryFailed(spare.id, Resources.formatFailureKind(refused));
    Assert.areEqual(`${work.id}|1|1`, `${back?.provider?.id}|${host.adapter.requests.filter(t => t.isolated).length}|${host.log.lines.filter(t => t === failed).length}`);
    Assert.isTrue((back?.prompt ?? String.empty).includes("compacting-ask"));
  }

  @TestMethod
  public async asksTheSummaryAgainFromAFailedPointThatARewindRemovedOnceTheChatReachesItAgain(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    const refused = new TypeError("refused");
    const failed = Resources.formatOwnSummaryFailed(spare.id, Resources.formatFailureKind(refused));
    const compaction = [new TurnDetail(DetailKind.Note, "Context compacted", { [Resources.compactionField]: true }, "compact-1")];
    host.adapter.readCompaction = (): Promise<string | null> => Promise.resolve(null);
    host.adapter.holdTurn = (request): Promise<void> => request.isolated ? Promise.reject(refused) : Promise.resolve();
    await ReplySustainTests.ask(host, chat, bob, "first-ask");
    host.adapter.runsIsolated();
    host.adapter.extraDetails = compaction;
    await ReplySustainTests.ask(host, chat, bob, "compacting-ask");
    host.adapter.extraDetails = [];
    host.adapter.limits.set(work.id, new UsageLimit(new Date(ReplySustainTests.hour).toISOString()));
    await ReplySustainTests.ask(host, chat, bob, "limit-ask");
    const failedBefore = host.log.lines.filter(t => t === failed).length;
    const rewound = (await host.messages.listAsync(new MessageListParams(chat.id, null))).find(t => t.sequence === 2);
    Assert.isDefined(rewound);
    host.adapter.limits.delete(work.id);
    await host.engine.rewindAsync(new ChatRewindParams(chat.id, rewound.id, false));
    host.timer.jump(ReplySustainTests.hour + 1);
    await ReplySustainTests.takeBackAsync(host, bob);
    host.adapter.extraDetails = compaction;
    await ReplySustainTests.ask(host, chat, bob, "compacting-again");
    host.adapter.extraDetails = [];
    host.adapter.limits.set(work.id, new UsageLimit(new Date(ReplySustainTests.hour * 3).toISOString()));

    await ReplySustainTests.ask(host, chat, bob, "limit-again");

    const asked = host.adapter.requests.filter(t => t.isolated);
    const again = host.adapter.requests.find(t => t.prompt.includes("compacting-again") && !t.isolated);
    Assert.areEqual(`1|2|2|${work.id}`, `${failedBefore}|${asked.length}|${host.log.lines.filter(t => t === failed).length}|${again?.provider?.id}`);
    Assert.isTrue((asked.at(-1)?.prompt ?? String.empty).includes("compacting-again"));
    Assert.isFalse((asked.at(-1)?.prompt ?? String.empty).includes("compacting-ask"));
  }

  @TestMethod
  public async dropsTheMoveNotePostedBeforeTheSummaryWhenTheTurnRunsOnItsOwnAccount(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    await ReplySustainTests.prepareSummaryRoomAsync(host, chat, spare);
    await ReplySustainTests.ask(host, chat, bob, "first-ask");
    host.adapter.extraDetails = [new TurnDetail(DetailKind.Note, "Context compacted", { [Resources.compactionField]: true }, "compact-1")];
    await ReplySustainTests.ask(host, chat, bob, "compacting-ask");
    host.adapter.extraDetails = [];
    host.adapter.limits.set(work.id, new UsageLimit(new Date(ReplySustainTests.hour).toISOString()));
    await ReplySustainTests.ask(host, chat, bob, ReplySustainTests.longAsk("limit-ask"));
    host.adapter.limits.delete(work.id);

    await ReplySustainTests.ask(host, chat, bob, ReplySustainTests.longAsk("after-ask"));

    await ReplySustainTests.assertRanWithoutMoveNoteAsync(host, chat, spare, work);
  }

  @TestMethod
  public async dropsTheMoveNotePostedBeforeTheSummaryWhenACompactAskIsAnsweredOnItsOwnAccountWithoutATurn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    await ReplySustainTests.prepareSummaryRoomAsync(host, chat, spare);
    await ReplySustainTests.ask(host, chat, bob, "first-ask");
    host.adapter.extraDetails = [new TurnDetail(DetailKind.Note, "Context compacted", { [Resources.compactionField]: true }, "compact-1")];
    await ReplySustainTests.ask(host, chat, bob, "compacting-ask");
    host.adapter.extraDetails = [];
    host.adapter.limits.set(work.id, new UsageLimit(new Date(ReplySustainTests.hour).toISOString()));
    await ReplySustainTests.ask(host, chat, bob, ReplySustainTests.longAsk("limit-ask"));
    host.adapter.limits.delete(work.id);
    await ReplySustainTests.refuseCompactAsync(host, bob);
    const asked = host.adapter.requests.length;

    await ReplySustainTests.ask(host, chat, bob, "/compact");

    Assert.areEqual(`${spare.id}|summary|${MessageStatus.Completed}||true`, await ReplySustainTests.compactAnswerAsync(host, chat, asked, ReplySustainTests.compactRefusal));
  }

  @TestMethod
  public async answersACompactAskOnTheAccountItsSessionIsOnWithoutASummaryOrAMoveNote(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    const other = await host.createProviderAsync("fake", "Other");
    await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { fallbacks: [new TeammateFallback(spare.id, "fake-small", "low"), new TeammateFallback(other.id, null, null)] }));
    await ReplySustainTests.prepareSummaryRoomAsync(host, chat, spare);
    host.adapter.limits.set(work.id, new UsageLimit(new Date(ReplySustainTests.hour).toISOString()));
    await ReplySustainTests.ask(host, chat, bob, ReplySustainTests.longAsk("first-ask"));
    host.adapter.extraDetails = [new TurnDetail(DetailKind.Note, "Context compacted", { [Resources.compactionField]: true }, "compact-1")];
    await ReplySustainTests.ask(host, chat, bob, ReplySustainTests.longAsk("compacting-ask"));
    host.adapter.extraDetails = [];
    await ReplySustainTests.refuseCompactAsync(host, bob);
    const asked = host.adapter.requests.length;

    await ReplySustainTests.ask(host, chat, bob, "/compact");

    Assert.areEqual(`|turn|${MessageStatus.Completed}||true`, await ReplySustainTests.compactAnswerAsync(host, chat, asked, ReplySustainTests.compactRefusal));
  }

  @TestMethod
  public async replacesTheMoveNotePostedBeforeTheSummaryWithTheNextFallbacksWhenACompactAskIsAnsweredThere(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    await ReplySustainTests.prepareSummaryRoomAsync(host, chat, spare);
    await ReplySustainTests.ask(host, chat, bob, "first-ask");
    host.adapter.extraDetails = [new TurnDetail(DetailKind.Note, "Context compacted", { [Resources.compactionField]: true }, "compact-1")];
    await ReplySustainTests.ask(host, chat, bob, "compacting-ask");
    host.adapter.extraDetails = [];
    host.adapter.limits.set(work.id, new UsageLimit(new Date(ReplySustainTests.hour).toISOString()));
    await ReplySustainTests.ask(host, chat, bob, ReplySustainTests.longAsk("limit-ask"));
    const other = await host.createProviderAsync("fake", "Other");
    await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { fallbacks: [new TeammateFallback(spare.id, "fake-small", "low"), new TeammateFallback(other.id, null, null)],
      role: ReplySustainTests.longAsk("role") }));
    const asked = host.adapter.requests.length;

    await ReplySustainTests.ask(host, chat, bob, "/compact");

    const moved = Resources.formatSustainMoved(work.label, other.label, "Bob");
    Assert.areEqual(`${spare.id}|summary|${MessageStatus.Completed}|${moved}|true`, await ReplySustainTests.compactAnswerAsync(host, chat, asked, Resources.nothingToCompact));
  }

  @TestMethod
  public async addsTheFallbacksMoveNoteOnceToACompactAskAnsweredThereWithNoEarlyNote(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    const second = await host.createChatAsync(await host.openProjectAsync("beta"));
    host.adapter.limits.set(work.id, new UsageLimit(null));
    await ReplySustainTests.ask(host, chat, bob, "limited");
    const asked = host.adapter.requests.length;

    await ReplySustainTests.ask(host, second, bob, "/compact");

    const last = (await ReplySustainTests.repliesAsync(host, second)).at(-1);
    Assert.areEqual(`${MessageStatus.Completed}|${Resources.formatSustainMoved(work.label, spare.label, "Bob")}|true|0`, [last?.status,
      last?.details.filter(t => ReplySustainTests.sourceOf(t.payload) === Resources.sustainSource).map(t => t.text).join(","),
      last?.details.some(t => t.text === Resources.nothingToCompact), host.adapter.requests.length - asked].join("|"));
    const note = last?.details.find(t => ReplySustainTests.sourceOf(t.payload) === Resources.sustainSource);
    Assert.areEqual("null undefined", [Resources.sustainSessionField, Resources.sustainHandoverField]
      .map(t => String(ReplySustainTests.objectOf(note?.payload ?? null)[t])).join(" "));
  }

  @TestMethod
  public async runsTheTurnOnTheAccountItsSessionIsOnWithoutASummaryOrAMoveNote(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    const other = await host.createProviderAsync("fake", "Other");
    await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { fallbacks: [new TeammateFallback(spare.id, "fake-small", "low"), new TeammateFallback(other.id, null, null)] }));
    await ReplySustainTests.prepareSummaryRoomAsync(host, chat, spare);
    host.adapter.limits.set(work.id, new UsageLimit(new Date(ReplySustainTests.hour).toISOString()));
    await ReplySustainTests.ask(host, chat, bob, ReplySustainTests.longAsk("first-ask"));
    host.adapter.extraDetails = [new TurnDetail(DetailKind.Note, "Context compacted", { [Resources.compactionField]: true }, "compact-1")];
    await ReplySustainTests.ask(host, chat, bob, ReplySustainTests.longAsk("compacting-ask"));
    host.adapter.extraDetails = [];
    const asked = host.adapter.requests.length;

    await ReplySustainTests.ask(host, chat, bob, ReplySustainTests.longAsk("after-ask"));

    const requests = host.adapter.requests.slice(asked);
    const last = (await ReplySustainTests.repliesAsync(host, chat)).at(-1);
    Assert.areEqual(`${other.id}|${MessageStatus.Completed}|0`, [requests.map(t => t.provider?.id).join(","), last?.status,
      last?.details.filter(t => ReplySustainTests.sourceOf(t.payload) === Resources.sustainSource).length].join("|"));
  }

  @TestMethod
  public async postsNoMoveNoteBeforeTheSummaryOfAReturnWhileEveryAccountIsOut(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeAsync(host, true);
    const until = new Date(ReplySustainTests.hour).toISOString();
    host.adapter.readCompaction = (): Promise<string | null> => Promise.resolve(null);
    await ReplySustainTests.ask(host, chat, bob, "first-ask");
    host.adapter.extraDetails = [new TurnDetail(DetailKind.Note, "Context compacted", { [Resources.compactionField]: true }, "compact-1")];
    await ReplySustainTests.ask(host, chat, bob, "compacting-ask");
    host.adapter.extraDetails = [];
    host.adapter.limits.set(work.id, new UsageLimit(until));
    await ReplySustainTests.ask(host, chat, bob, "moved-ask");
    host.adapter.limits.set(spare.id, new UsageLimit(until));
    await ReplySustainTests.ask(host, chat, bob, "spare-ask");
    host.adapter.limits.clear();

    await ReplySustainTests.dropKeptAsync(host, work);
    await ReplySustainTests.ask(host, chat, bob, "back-ask");

    const back = host.adapter.requests.at(-1);
    const reply = (await ReplySustainTests.repliesAsync(host, chat)).at(-1);
    Assert.areEqual(`${work.id}|0`, `${back?.provider?.id}|${reply?.details.filter(t => t.kind === DetailKind.Note).length}`);
    Assert.isTrue((back?.prompt ?? String.empty).includes("first-ask"));
  }

  private static async fillWindow(host: CoreHost, chat: Chat, provider: Provider, windowTokens: number = Resources.handoverProviderRoomTokens): Promise<void> {
    host.adapter.usage = new ReplyUsage(10, 10, null, new ContextUsage(100, windowTokens, null));
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "hi", null, null),
      new RequestedSettings("fake", "fake-small", null), provider.id));
    await host.engine.waitForIdle();
    host.adapter.usage = null;
  }

  private static async prepareSummaryRoomAsync(host: CoreHost, chat: Chat, provider: Provider): Promise<void> {
    host.adapter.readCompaction = (): Promise<string | null> => Promise.resolve(null);
    host.adapter.runsIsolated();
    await ReplySustainTests.fillWindow(host, chat, provider, Resources.handoverProviderRoomTokens + Math.ceil(8_000 / Resources.handoverBytesPerToken));
  }

  private static async assertRanWithoutMoveNoteAsync(host: CoreHost, chat: Chat, summarizer: Provider, ran: Provider): Promise<void> {
    const requests = host.adapter.requests;
    const last = (await ReplySustainTests.repliesAsync(host, chat)).at(-1);
    Assert.areEqual(`${summarizer.id}|${Resources.formatOwnSummaryPrompt(String.empty)}|${ran.id}|${MessageStatus.Completed}|0`, [requests.filter(t => t.isolated).at(-1)?.provider?.id,
      requests.filter(t => t.isolated).at(-1)?.prompt.slice(0, Resources.formatOwnSummaryPrompt(String.empty).length), requests.at(-1)?.provider?.id, last?.status,
      last?.details.filter(t => ReplySustainTests.sourceOf(t.payload) === Resources.sustainSource).length].join("|"));
  }

  private static async refuseCompactAsync(host: CoreHost, teammate: Teammate): Promise<void> {
    const abilities = host.adapter.descriptor.abilities;
    if (Object.isNull(abilities))
      throw new Error("The fake provider lists no abilities.");
    host.adapter.descriptor = ProviderKind.fromJson({ ...host.adapter.descriptor.toJson(),
      abilities: new ProviderAbilities({ ...abilities.cells, [ProviderAbility.Compact]: AbilityCell.cannot(ReplySustainTests.compactReason) }).toJson() });
    await host.teammates.updateAsync(TeammateUpdateParams.of(teammate.id, { role: ReplySustainTests.longAsk("role") }));
  }

  private static async compactAnswerAsync(host: CoreHost, chat: Chat, asked: number, answer: string): Promise<string> {
    const requests = host.adapter.requests.slice(asked);
    const summary = requests.filter(t => t.isolated).at(-1);
    const last = (await ReplySustainTests.repliesAsync(host, chat)).at(-1);
    return [summary?.provider?.id, summary?.prompt.startsWith(Resources.formatOwnSummaryPrompt(String.empty)) === true && !requests.some(t => !t.isolated) ? "summary" : "turn",
      last?.status, last?.details.filter(t => ReplySustainTests.sourceOf(t.payload) === Resources.sustainSource).map(t => t.text).join(","),
      last?.details.some(t => t.text === answer)].join("|");
  }

  private static longAsk(text: string): string {
    return `${text} ${"x".repeat(12_000)}`;
  }

  private static isAtLimit(reply: Message): boolean {
    return reply.status === MessageStatus.Running && !Object.isNullOrUndefined(reply.provenance?.observed.kind);
  }

  private static onLimit(host: CoreHost, teammate: Teammate, stop: (reply: Message) => Promise<unknown>): Promise<unknown>[] {
    const stops: Promise<unknown>[] = [];
    host.events.subscribe({
      onEvent: event => {
        if (event.name !== EventName.MessageUpdated || stops.length > 0)
          return;
        const message = Message.fromJson(event.payload);
        if (message.teammateId === teammate.id && ReplySustainTests.isAtLimit(message))
          stops.push(stop(message));
      }
    });
    return stops;
  }

  private static async limitedOnce(host: CoreHost, chat: Chat, work: Provider, bob: Teammate, stops: readonly Promise<unknown>[]): Promise<void> {
    host.adapter.limits.set(work.id, new UsageLimit(null));

    await ReplySustainTests.ask(host, chat, bob, "one");
    await Promise.all(stops);

    Assert.areEqual(`1|${work.id}|${MessageStatus.Cancelled}|0`, [stops.length, host.adapter.requests.map(t => t.provider?.id).join(","),
      (await ReplySustainTests.repliesAsync(host, chat)).map(t => t.status).join(","), (await ReplySustainTests.notesAsync(host, chat)).length].join("|"));
  }

  @TestMethod
  public async movesAReadOnlyTeammateToTheOtherKindsReadOnlyModeAndNeverItsPlanMode(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const other = ReplySustainTests.otherKind(host, ["accept", "plan", "look", "manual"], new ModeMarks(["accept"], ["plan", "look"], ["manual"]), "plan");
    ReplySustainTests.ownModes(host, ["edit", "read"], new ModeMarks(["edit"], ["read"]));
    const { chat, work, bob } = await ReplySustainTests.arrangeKindsAsync(host, "read");
    host.adapter.limits.set(work.id, new UsageLimit(new Date(ReplySustainTests.hour).toISOString()));

    await ReplySustainTests.ask(host, chat, bob, "one");
    await ReplySustainTests.ask(host, chat, bob, "two");

    Assert.areEqual("read", host.adapter.requests.map(t => String(t.requested.mode)).join(","));
    Assert.areEqual("look,look", other.requests.map(t => String(t.requested.mode)).join(","));
  }

  @TestMethod
  public async keepsTheCeilingOnAPersonsDirectRequestThatNoHandOffCardChecks(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const other = ReplySustainTests.otherKind(host, ["accept", "look"], new ModeMarks(["accept"], ["look"]), null);
    ReplySustainTests.ownModes(host, ["edit", "read"], new ModeMarks(["edit"], ["read"]));
    const { chat, work, bob } = await ReplySustainTests.arrangeKindsAsync(host, "read");
    host.adapter.limits.set(work.id, new UsageLimit(new Date(ReplySustainTests.hour).toISOString()));

    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob change the file", null, null, [], [bob.id]));
    await host.engine.waitForIdle();

    Assert.areEqual(0, (await ReplySustainTests.cardsAsync(host, chat, bob)).length);
    const asked = (await host.messages.listAsync(new MessageListParams(chat.id, null))).filter(t => Object.isNull(t.teammateId));
    Assert.isTrue(asked.length > 0 && asked.every(t => Object.isNull(t.sender)));
    const texts = (await ReplySustainTests.repliesAsync(host, chat)).flatMap(t => t.details.map(d => d.text));
    Assert.areEqual("look", other.requests.map(t => String(t.requested.mode)).join(","), texts.join("|"));
  }

  @TestMethod
  public async keepsAChatsOwnModeOnTheOtherKindByWhatItAllowsAndGoesBelowItWhenTheKindHasNothingAtItsLevel(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const other = ReplySustainTests.otherKind(host, ["write", "read", "all"], new ModeMarks(["write"], ["read"], [], ["all"]), null);
    ReplySustainTests.ownModes(host, ["auto", "ask", "full"], new ModeMarks(["auto"], [], ["ask"], ["full"]));
    const { chat, work, bob } = await ReplySustainTests.arrangeKindsAsync(host, "full");
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, bob.id));
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, bob.id, "ask"));
    host.adapter.limits.set(work.id, new UsageLimit(new Date(ReplySustainTests.hour).toISOString()));

    await ReplySustainTests.ask(host, chat, bob, "one");

    Assert.areEqual("ask", host.adapter.requests.map(t => String(t.requested.mode)).join(","));
    Assert.areEqual("read", other.requests.map(t => String(t.requested.mode)).join(","));
  }

  @TestMethod
  public async listsWithAChatsMemberTheProvidersItsModeThereKeepsItFromGoingOnWith(): Promise<void> {
    await using host = await CoreHost.createAsync();
    ReplySustainTests.otherKind(host, ["accept", "plan"], new ModeMarks(["accept"], ["plan"]), "plan");
    ReplySustainTests.ownModes(host, ["edit", "read"], new ModeMarks(["edit"], ["read"]));
    const { chat, spare, bob } = await ReplySustainTests.arrangeKindsAsync(host, "edit");
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, bob.id));
    const unfitAsync = async (): Promise<string> => {
      const answer = await host.dispatcher.dispatch(new Request("members", MethodName.ChatListMembers, new ChatIdParams(chat.id).toJson()));
      Assert.isTrue(Array.isArray(answer.payload), JSON.stringify(answer.toJson()));
      return JsonReader.fromValue({ members: answer.payload }).readObjectArray("members")
        .map(t => t.hasField("unfitProviderIds") ? t.readStringArray("unfitProviderIds").join(",") : String.empty).join("|");
    };

    const allowed = await unfitAsync();
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, bob.id, "read"));
    const readOnly = await unfitAsync();
    await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { sustain: false }, bob.providerId));

    Assert.areEqual(["", spare.id, ""].join(" "), [allowed, readOnly, await unfitAsync()].join(" "));
  }

  @TestMethod
  public async skipsAFallbackWhoseOnlyReadOnlyModeIsItsPlanModeAndNamesWhyWhenNoEntryIsLeft(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const other = ReplySustainTests.otherKind(host, ["accept", "plan"], new ModeMarks(["accept"], ["plan"]), "plan");
    ReplySustainTests.ownModes(host, ["edit", "read"], new ModeMarks(["edit"], ["read"]));
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeKindsAsync(host, "read");
    host.adapter.limits.set(work.id, new UsageLimit(new Date(ReplySustainTests.hour).toISOString()));

    await ReplySustainTests.ask(host, chat, bob, "one");
    await ReplySustainTests.ask(host, chat, bob, "two");

    Assert.areEqual(0, other.requests.length);
    Assert.areEqual(2, host.adapter.requests.length);
    const texts = (await ReplySustainTests.repliesAsync(host, chat)).flatMap(t => t.details.map(d => d.text));
    Assert.isTrue(texts.some(t => t.includes(Resources.formatSustainEntryModeUnkept(Resources.formatStoppedAccount("Fake provider", spare.label), "Bob"))));
  }

  @TestMethod
  public async skipsAFallbackWhoseModesCarryNoMarksWhenTheTeammatesOwnModeAsksBeforeEdits(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const other = ReplySustainTests.otherKind(host, ["yolo", "plain"], new ModeMarks([], []), null);
    ReplySustainTests.ownModes(host, ["ask", "full"], new ModeMarks([], [], ["ask"], ["full"]));
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeKindsAsync(host, "ask");
    host.adapter.limits.set(work.id, new UsageLimit(new Date(ReplySustainTests.hour).toISOString()));

    await ReplySustainTests.ask(host, chat, bob, "one");

    Assert.areEqual(0, other.requests.length);
    const texts = (await ReplySustainTests.repliesAsync(host, chat)).flatMap(t => t.details.map(d => d.text));
    Assert.isTrue(texts.some(t => t.includes(Resources.formatSustainEntryModeUnkept(Resources.formatStoppedAccount("Fake provider", spare.label), "Bob"))));
  }

  @TestMethod
  public async holdsATeammateWhoseOwnKindIsGoneToReadOnlyWhenItsReplyWouldMoveOn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const other = ReplySustainTests.otherKind(host, ["accept"], new ModeMarks(["accept"], []), null);
    ReplySustainTests.ownModes(host, ["edit"], new ModeMarks(["edit"], []));
    const { chat, work, spare, bob } = await ReplySustainTests.arrangeKindsAsync(host, "edit");
    host.adapter.limits.set(work.id, new UsageLimit(new Date(ReplySustainTests.hour).toISOString()));
    host.adapter.holdTurn = (): Promise<void> => {
      host.registry.unregister("fake");
      return Promise.resolve();
    };

    await ReplySustainTests.ask(host, chat, bob, "one");

    Assert.areEqual(0, other.requests.length);
    const texts = (await ReplySustainTests.repliesAsync(host, chat)).flatMap(t => t.details.map(d => d.text));
    Assert.isTrue(texts.some(t => t.includes(Resources.formatSustainEntryModeUnkept(Resources.formatStoppedAccount("Fake provider", spare.label), "Bob"))));
    Assert.isTrue(texts.some(t => t.includes(Resources.formatStoppedAccount("fake", work.label))));
  }

  @TestMethod
  public async keepsOutsideWorkWithinTheOwnKindsDefaultModeOnAFallback(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const other = ReplySustainTests.otherKind(host, ["accept", "plan"], new ModeMarks(["accept"], ["plan"]), "plan");
    ReplySustainTests.ownModes(host, ["read", "edit"], new ModeMarks(["edit"], ["read"]));
    const { work, bob } = await ReplySustainTests.arrangeKindsAsync(host, "edit");
    host.adapter.limits.set(work.id, new UsageLimit(new Date(ReplySustainTests.hour).toISOString()));

    await host.engine.sendOutsideAsync(bob.id, "one", "Codex");
    await host.engine.waitForIdle();

    Assert.areEqual(0, other.requests.length);
    Assert.areEqual("read", host.adapter.requests.map(t => String(t.requested.mode)).join(","));
  }

  @TestMethod
  public async refusesAMovedTurnWhoseModeNoLongerStaysWithinTheTeammatesOwnWhenItLaunches(): Promise<void> {
    const lowered: { run: (() => Promise<void>) | null } = { run: null };
    await using host = await CoreHost.createAsync(false, false, undefined, undefined, async () => {
      await lowered.run?.();
      return null;
    });
    const other = ReplySustainTests.otherKind(host, ["write", "look"], new ModeMarks(["write"], ["look"]), null);
    ReplySustainTests.ownModes(host, ["edit", "read"], new ModeMarks(["edit"], ["read"]));
    const { chat, work, bob } = await ReplySustainTests.arrangeKindsAsync(host, "edit");
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, bob.id));
    host.adapter.limits.set(work.id, new UsageLimit(new Date(ReplySustainTests.hour).toISOString()));
    lowered.run = async () => {
      if (host.adapter.requests.length === 1)
        await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, bob.id, "read"));
    };

    await ReplySustainTests.ask(host, chat, bob, "one");

    Assert.areEqual(0, other.requests.length);
    const texts = (await ReplySustainTests.repliesAsync(host, chat)).flatMap(t => t.details.map(d => d.text));
    Assert.isTrue(texts.includes(Resources.formatModeCeilingChanged("Bob", "Fake provider")));
  }

  @TestMethod
  public async refusesAMovedTurnWhenItsKindHasNoModeLeftWithinTheTeammatesOwnOnceItLaunches(): Promise<void> {
    const lowered: { run: (() => Promise<void>) | null } = { run: null };
    await using host = await CoreHost.createAsync(false, false, undefined, undefined, async () => {
      await lowered.run?.();
      return null;
    });
    const other = ReplySustainTests.otherKind(host, ["write"], new ModeMarks(["write"], []), null);
    ReplySustainTests.ownModes(host, ["edit", "read"], new ModeMarks(["edit"], ["read"]));
    const { chat, work, bob } = await ReplySustainTests.arrangeKindsAsync(host, "edit");
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, bob.id));
    host.adapter.limits.set(work.id, new UsageLimit(new Date(ReplySustainTests.hour).toISOString()));
    lowered.run = async () => {
      if (host.adapter.requests.length === 1)
        await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, bob.id, "read"));
    };

    await ReplySustainTests.ask(host, chat, bob, "one");

    Assert.areEqual(0, other.requests.length);
    const texts = (await ReplySustainTests.repliesAsync(host, chat)).flatMap(t => t.details.map(d => d.text));
    Assert.isTrue(texts.includes(Resources.formatModeCeilingUnkept("Bob", "Fake provider")));
  }

  @TestMethod
  public async refusesAMovedTurnThatPlansFirstWhenItsWorkingModeNoLongerStaysWithinTheTeammatesOwnOnceItLaunches(): Promise<void> {
    const lowered: { run: (() => Promise<void>) | null } = { run: null };
    await using host = await CoreHost.createAsync(false, false, undefined, undefined, async () => {
      await lowered.run?.();
      return null;
    });
    const other = ReplySustainTests.otherKind(host, ["write", "look", "plan"], new ModeMarks(["write"], ["look", "plan"]), "plan");
    ReplySustainTests.ownModes(host, ["edit", "read", "think"], new ModeMarks(["edit"], ["read", "think"]));
    host.adapter.planMode = "think";
    const { chat, work, bob } = await ReplySustainTests.arrangeKindsAsync(host, "edit");
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, bob.id));
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    host.adapter.limits.set(work.id, new UsageLimit(new Date(ReplySustainTests.hour).toISOString()));
    lowered.run = async () => {
      if (host.adapter.requests.length === 1)
        await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, bob.id, "read"));
    };

    await ReplySustainTests.ask(host, chat, bob, "one");

    Assert.areEqual(0, other.requests.length);
    const texts = (await ReplySustainTests.repliesAsync(host, chat)).flatMap(t => t.details.map(d => d.text));
    Assert.isTrue(texts.includes(Resources.formatModeCeilingChanged("Bob", "Fake provider")));
  }

  private static otherKind(host: CoreHost, ids: readonly string[], marks: ModeMarks, planMode: string | null): FakeProviderAdapter {
    const other = new FakeProviderAdapter("other");
    ReplySustainTests.mark(other, ids, marks);
    other.planMode = planMode;
    host.registry.register(other);
    return other;
  }

  private static ownModes(host: CoreHost, ids: readonly string[], marks: ModeMarks): void {
    ReplySustainTests.mark(host.adapter, ids, marks);
  }

  private static mark(adapter: FakeProviderAdapter, ids: readonly string[], marks: ModeMarks): void {
    adapter.modeIds = ids;
    adapter.editsUnaskedModes = marks.editsUnasked;
    adapter.readOnlyModes = marks.readOnly;
    adapter.asksBeforeEditsModes = marks.asks;
    adapter.unrestrictedModes = marks.unrestricted;
  }

  private static async arrangeKindsAsync(host: CoreHost, mode: string): Promise<{ chat: Chat; work: Provider; spare: Provider; bob: Teammate }> {
    const chat = await host.createChatAsync();
    const work = await host.createProviderAsync("fake", "Work");
    const spare = await host.createProviderAsync("other", "Spare");
    const created = await host.teammates.createAsync(new TeammateCreateParams("Bob", "Implement carefully", work.id, Harness.Provider, "model-b", "low", null,
      mode));
    const bob = await host.teammates.updateAsync(TeammateUpdateParams.of(created.id, { sustain: true,
      fallbacks: [new TeammateFallback(spare.id, "fake-small", "low")] }));
    return { chat, work, spare, bob };
  }

  private static async dropKeptAsync(host: CoreHost, provider: Provider): Promise<void> {
    await host.context.database.connection.runInTransactionAsync(t => host.chats.forgetKeptSessionsAsync(provider.id, t));
  }

  private static async repliesAsync(host: CoreHost, chat: Chat): Promise<readonly Message[]> {
    return (await host.messages.listAsync(new MessageListParams(chat.id, null))).filter(t => !Object.isNull(t.teammateId));
  }

  private static async arrangePoolsAsync(host: CoreHost): Promise<{ chat: Chat; work: Provider; spare: Provider; gemini: Teammate; claude: Teammate }> {
    host.adapter.descriptor = ProviderKind.fromJson({ ...host.adapter.descriptor.toJson(), limitPools: [
      { id: "gemini", displayName: "Gemini", modelPrefix: "gemini-" }, { id: "3p", displayName: "Claude and GPT", modelPrefix: "" }] });
    const chat = await host.createChatAsync();
    const work = await host.createProviderAsync("fake", "Work");
    const spare = await host.createProviderAsync("fake", "Spare");
    const create = async (name: string, model: string): Promise<Teammate> => {
      const created = await host.teammates.createAsync(new TeammateCreateParams(name, "Implement carefully", work.id, Harness.Provider, model, "low"));
      return host.teammates.updateAsync(TeammateUpdateParams.of(created.id, { sustain: true, fallbacks: [new TeammateFallback(spare.id, "claude-opus", "low")] }));
    };
    return { chat, work, spare, gemini: await create("Gem", "gemini-neon"), claude: await create("Opus", "claude-opus") };
  }

  private static async arrangeAsync(host: CoreHost, sustain: boolean): Promise<{ chat: Chat; work: Provider; spare: Provider; bob: Teammate }> {
    const chat = await host.createChatAsync();
    const work = await host.createProviderAsync("fake", "Work");
    const spare = await host.createProviderAsync("fake", "Spare");
    const created = await host.teammates.createAsync(new TeammateCreateParams("Bob", "Implement carefully", work.id, Harness.Provider, "model-b", "low"));
    const bob = await host.teammates.updateAsync(TeammateUpdateParams.of(created.id, { sustain, fallbacks: [new TeammateFallback(spare.id, "fake-small", "low")] }));
    return { chat, work, spare, bob };
  }

  private static holdLookingAt(host: CoreHost, provider: Provider): { readonly started: Promise<void>; readonly goOn: () => void } {
    const [started, gate] = [Promise.withResolvers<void>(), Promise.withResolvers<void>()];
    const findWindowTokensAsync = host.messages.findWindowTokensAsync.bind(host.messages);
    host.messages.findWindowTokensAsync = async (providerId, model) => {
      if (providerId === provider.id) {
        started.resolve();
        await gate.promise;
      }
      return findWindowTokensAsync(providerId, model);
    };
    return { started: started.promise, goOn: gate.resolve };
  }

  private static async compactedAsync(host: CoreHost, chat: Chat, teammate: Teammate): Promise<void> {
    await ReplySustainTests.ask(host, chat, teammate, "first-ask");
    host.adapter.runsIsolated();
    host.adapter.extraDetails = [new TurnDetail(DetailKind.Note, "Context compacted", { [Resources.compactionField]: true }, "compact-1")];
    await ReplySustainTests.ask(host, chat, teammate, "compacting-ask");
    host.adapter.extraDetails = [];
  }

  private static waitAsync(wait: ISecretWait | null | undefined): Promise<string | null> {
    const read = new Promise<string | null>(() => undefined);
    return (wait?.awaitAsync(read) ?? read).catch(() => null);
  }

  private static waitNotesOf(message: Message | undefined): number {
    return message?.details.filter(t => t.text === Resources.secretWaitingOn(process.platform)).length ?? 0;
  }

  private static async cardsAsync(host: CoreHost, chat: Chat, teammate: Teammate): Promise<readonly Approval[]> {
    const replies = (await ReplySustainTests.repliesAsync(host, chat)).filter(t => t.teammateId === teammate.id);
    return (await Promise.all(replies.map(t => host.approvals.listPendingAsync(t.id)))).flat();
  }

  private static async wokenAsync(host: CoreHost, asked: TurnWake, written: string, limit: UsageLimit | null, action: ReplyAction | null = null,
    source: WakeTurn | null = null, beforeEnd: (() => Promise<void>) | null = null): Promise<WakeTurn> {
    const listener = source ?? host.adapter.lastListener;
    Assert.isNotNull(listener);
    const wake = await listener.onWakeAsync(asked);
    Assert.isNotNull(wake);
    await wake.onStartedAsync(new TurnStart("session-1", true, null));
    if (written.length > 0)
      await wake.onDetailAsync(new TurnDetail(DetailKind.Text, written, null, "w-1"));
    await beforeEnd?.();
    const failed = !Object.isNull(limit) || !Object.isNull(action);
    wake.end(new TurnResult(failed ? TurnOutcome.Failed : TurnOutcome.Completed, "session-1", new ObservedSettings("fake", null, null, null),
      failed ? "The provider refused the turn." : null, null, action, limit));
    await host.engine.waitForIdle();
    return wake;
  }

  private static async takeBackAsync(host: CoreHost, teammate: Teammate): Promise<void> {
    await host.teammates.updateAsync(TeammateUpdateParams.of(teammate.id, { providerId: teammate.providerId }, teammate.providerId));
  }

  private static async ask(host: CoreHost, chat: Chat, teammate: Teammate, text: string): Promise<void> {
    await host.engine.sendAsync(new MessageSendParams(chat.id, `@${teammate.name} ${text}`, null, null, [], [teammate.id]));
    await host.engine.waitForIdle();
  }

  private static async errorsAsync(host: CoreHost, chat: Chat): Promise<readonly string[]> {
    return (await ReplySustainTests.repliesAsync(host, chat)).flatMap(t => t.details.filter(d => d.kind === DetailKind.Error).map(d => d.text));
  }

  private static async markedErrorsAsync(host: CoreHost, chat: Chat): Promise<readonly string[]> {
    return (await ReplySustainTests.repliesAsync(host, chat)).flatMap(t => t.details.filter(d => d.kind === DetailKind.Error)
      .map(d => WrittenTime.rewrite(d.text, WrittenTime.ofPayload(d.payload), u => `<${u.at}>`)));
  }

  private static failuresPublished(host: CoreHost, teammateId: string): number {
    const updates = host.listener.events.filter(t => t.name === EventName.MessageUpdated).map(t => Message.fromJson(t.payload)).filter(t => t.teammateId === teammateId);
    const latest = updates.at(-1)?.id;
    return updates.filter(t => t.id === latest && t.status === MessageStatus.Failed).length;
  }

  private static stopped(label: string): string {
    return Resources.formatStoppedAccount("Fake provider", label);
  }

  private static allOut(label: string, entries: readonly string[]): string {
    return ReplySustainTests.said(Resources.formatUsageLimitStopped(ReplySustainTests.stopped(label), Resources.formatSustainAllOut(entries)));
  }

  private static said(stopped: string): string {
    return Resources.formatUsageLimitStoppedSaying(stopped, "Fixture reached its usage limit");
  }

  private static async notesAsync(host: CoreHost, chat: Chat): Promise<readonly string[]> {
    return (await ReplySustainTests.sustainDetailsAsync(host, chat)).map(t => t.text);
  }

  private static async movedFieldAsync(host: CoreHost, chat: Chat, field: string): Promise<string> {
    return (await ReplySustainTests.sustainDetailsAsync(host, chat)).map(t => String(ReplySustainTests.objectOf(t.payload)[field])).join("|");
  }

  private static async sustainDetailsAsync(host: CoreHost, chat: Chat): Promise<readonly MessageDetail[]> {
    return (await host.messages.listAsync(new MessageListParams(chat.id, null)))
      .flatMap(t => t.details.filter(d => ReplySustainTests.sourceOf(d.payload) === Resources.sustainSource));
  }

  private static objectOf(payload: JsonValue): JsonObject {
    return ReplySustainTests.isObject(payload) ? payload : {};
  }

  private static sourceOf(payload: JsonValue): JsonValue | undefined {
    return ReplySustainTests.isObject(payload) ? payload["source"] : undefined;
  }

  private static isObject(payload: JsonValue): payload is JsonObject {
    return typeof payload === "object" && payload !== null && !Array.isArray(payload);
  }
}
