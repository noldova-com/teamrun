/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { ChatEngine, Resources, SignInCheck, TurnDetail, UsageLimit } from "@noldova/teamrun.core";
import {
  AuthStatus, type Chat, ChatIdParams, ChatMemberModeParams, ChatMemberParams, ChatMemberSettings, ChatMemberSettingsParams, DetailKind, ErrorCode,
  EventName, Harness, MessageListParams, MessageSendParams, MethodName, PlanWindow, PlanWindowName, type Provider, ProviderEnabledParams, ProviderIdParams,
  ProviderKind, Request, type Teammate, TeammateCreateParams, TeammateFallback, TeammateFallbackEdit, TeammateMoveRefusal, type TeammateMoveResult,
  TeammateMoveToParams, TeammateUpdateParams
} from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { FakeProviderAdapter } from "../../fixtures/fake-provider-adapter.fixture.js";

interface IArrangedMoves {
  readonly chat: Chat;
  readonly work: Provider;
  readonly spare: Provider;
  readonly bob: Teammate;
}

@TestClass
export class AccountMovesTests {
  private static readonly hour: number = 3_600_000;

  @TestMethod
  public async movesATeammateInAllItsChatsWithOneQuietLineInEachAndThroughARestart(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await AccountMovesTests.arrangeAsync(host);
    const other = await host.createChatAsync(await host.openProjectAsync("beta"));
    await AccountMovesTests.askAsync(host, chat, "one");
    await AccountMovesTests.askAsync(host, other, "two");

    const [moved] = await host.engine.moveTeammatesAsync(new TeammateMoveToParams([bob.id], null, spare.id));
    await AccountMovesTests.askAsync(host, chat, "three");
    await AccountMovesTests.askAsync(host, chat, "four");
    await host.engine.shutdown();
    const engine = new ChatEngine(host.context, host.projects, host.chats, host.messages, host.approvals, host.providers, host.teammates, host.registry,
      host.events, null, undefined, null, undefined, host.tasks, null, null, null, null, null, null, undefined, undefined, host.timer);
    await engine.sendAsync(new MessageSendParams(other.id, "@Bob five", null, null, [], [bob.id]));
    await engine.waitForIdle();
    await engine.shutdown();

    Assert.areEqual(JSON.stringify([spare.id, null, "Bob goes on with Spare."]), JSON.stringify([moved?.worksOn?.providerId, moved?.reason, moved?.message]));
    Assert.areEqual([work.id, work.id, spare.id, spare.id, spare.id].join(), AccountMovesTests.accountsOf(host));
    Assert.areEqual("Bob goes on with Spare", await AccountMovesTests.notesAsync(host, chat));
    Assert.areEqual("Bob goes on with Spare", await AccountMovesTests.notesAsync(host, other));
  }

  @TestMethod
  public async endsARunningReplyWhereItStartedAndRunsTheNextOneOnTheNewAccount(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await AccountMovesTests.arrangeAsync(host);
    const [started, gate] = [Promise.withResolvers<void>(), Promise.withResolvers<void>()];
    host.adapter.holdTurn = async () => {
      started.resolve();
      await gate.promise;
    };
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob one", null, null, [], [bob.id]));
    await started.promise;

    await host.engine.moveTeammatesAsync(new TeammateMoveToParams([bob.id], null, spare.id));
    gate.resolve();
    await host.engine.waitForIdle();
    const afterFirst = await AccountMovesTests.notesAsync(host, chat);
    host.adapter.holdTurn = null;
    await AccountMovesTests.askAsync(host, chat, "two");

    Assert.areEqual([work.id, spare.id].join(), AccountMovesTests.accountsOf(host));
    Assert.areEqual("", afterFirst);
    Assert.areEqual("Bob goes on with Spare", await AccountMovesTests.notesAsync(host, chat));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async staysOnTheChosenAccountUntilItIsUsedUpAndDoesNotGoBackAtItsReset(isInOneChat: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await AccountMovesTests.arrangeAsync(host);
    await AccountMovesTests.askAsync(host, chat, "zero");
    await host.engine.moveTeammatesAsync(new TeammateMoveToParams([bob.id], isInOneChat ? chat.id : null, spare.id));
    await AccountMovesTests.askAsync(host, chat, "one");
    const before = AccountMovesTests.accountsOf(host);
    host.adapter.limits.set(spare.id, new UsageLimit(new Date(AccountMovesTests.hour).toISOString()));

    await AccountMovesTests.askAsync(host, chat, "two");
    host.adapter.limits.delete(spare.id);
    host.timer.jump(AccountMovesTests.hour + 1);
    await AccountMovesTests.askAsync(host, chat, "three");

    const accounts = host.adapter.requests.map(t => t.provider?.id === spare.id);
    Assert.areEqual([work.id, spare.id].join(), before);
    Assert.areEqual("false,true,true,false,false", accounts.join());
    Assert.isFalse((await host.teammates.findAsync(bob.id))?.worksOnChosen ?? true);
    Assert.isNull((await host.chats.findMemberAsync(new ChatMemberParams(chat.id, bob.id)))?.worksOn ?? null);
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async keepsTheMoveMadeWhileAReplyBuildsItsHandoverToTheAccountBefore(isInOneChat: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await AccountMovesTests.arrangeAsync(host);
    const third = await host.createProviderAsync("fake", "Third");
    await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { fallbacks: [spare, third].map(t => new TeammateFallback(t.id, "fake-small", "low")) }));
    const reading = Promise.withResolvers<void>();
    const summary = Promise.withResolvers<string | null>();
    host.adapter.readCompaction = (): Promise<string | null> => {
      reading.resolve();
      return summary.promise;
    };
    host.adapter.extraDetails = [new TurnDetail(DetailKind.Note, "Context compacted", { [Resources.compactionField]: true }, "compact-1")];
    await AccountMovesTests.askAsync(host, chat, "one");
    host.adapter.extraDetails = [];
    const place = isInOneChat ? chat.id : null;
    await host.engine.moveTeammatesAsync(new TeammateMoveToParams([bob.id], place, spare.id));

    const asking = AccountMovesTests.askAsync(host, chat, "two");
    await reading.promise;
    await host.engine.moveTeammatesAsync(new TeammateMoveToParams([bob.id], place, third.id));
    summary.resolve("The work so far.");
    await asking;
    await AccountMovesTests.askAsync(host, chat, "three");

    Assert.areEqual([work.id, spare.id, third.id].join(), AccountMovesTests.accountsOf(host));
  }

  @TestMethod
  @TestData("everywhere")
  @TestData("chat")
  @TestData("own provider named")
  public async movesATeammateBackToItsOwnAccountThoughAnEarlierVersionStoredNoneInUse(way: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await AccountMovesTests.arrangeAsync(host);
    host.adapter.limits.set(work.id, new UsageLimit(new Date(AccountMovesTests.hour).toISOString()));
    await AccountMovesTests.askAsync(host, chat, "one");
    host.adapter.limits.delete(work.id);
    host.timer.jump(AccountMovesTests.hour + 1);
    await host.context.database.connection.executeAsync(new SqlQuery("UPDATE teammates SET json = json_remove(json, '$.worksOn') WHERE id = ?", [bob.id]));
    const stored = await host.teammates.findAsync(bob.id);

    if (way === "own provider named")
      await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { providerId: work.id }));
    else
      await host.engine.moveTeammatesAsync(new TeammateMoveToParams([bob.id], way === "chat" ? chat.id : null, work.id));
    await AccountMovesTests.askAsync(host, chat, "two");
    await AccountMovesTests.askAsync(host, chat, "three");

    Assert.isNull(stored?.worksOn);
    Assert.areEqual([work.id, spare.id, work.id, work.id].join(), AccountMovesTests.accountsOf(host));
  }

  @TestMethod
  public async movesOnlyTheTeammatesOfAChatThatHaveTheAccountAndOnlyInThatChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await AccountMovesTests.arrangeAsync(host);
    const other = await host.createChatAsync(await host.openProjectAsync("beta"));
    const third = await host.createProviderAsync("fake", "Third");
    const made = await host.teammates.createAsync(new TeammateCreateParams("Ann", null, work.id, Harness.Provider, "model-b", "low"));
    const ann = await host.teammates.updateAsync(TeammateUpdateParams.of(made.id, { sustain: true, fallbacks: [new TeammateFallback(third.id, null, null)] }));
    await AccountMovesTests.askAsync(host, chat, "one");
    await AccountMovesTests.askAsync(host, chat, "one", ann);

    const results = await host.engine.moveTeammatesAsync(new TeammateMoveToParams([], chat.id, spare.id));
    await AccountMovesTests.askAsync(host, chat, "two");
    await AccountMovesTests.askAsync(host, chat, "two", ann);
    await AccountMovesTests.askAsync(host, other, "two");

    Assert.areEqual("Ann wasn't moved: Spare isn't in its Sustain list.|Bob goes on with Spare.", results.map(t => t.message).toSorted().join("|"));
    Assert.areEqual([null, TeammateMoveRefusal.NotListed].join(), [bob, ann].map(t => results.find(u => u.teammateId === t.id)?.reason ?? null).join());
    Assert.areEqual([work.id, work.id, spare.id, work.id, work.id].join(), AccountMovesTests.accountsOf(host));
  }

  @TestMethod
  public async takesAChatMovedByHandAlongAndLeavesOnlyTheOneWithItsOwnProviderWhenTheWholeTeammateMoves(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await AccountMovesTests.arrangeAsync(host);
    const [third, far] = [await host.createProviderAsync("fake", "Third"), await host.createProviderAsync("fake", "Far")];
    await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { fallbacks: [spare, third].map(t => new TeammateFallback(t.id, "fake-small", "low")) }));
    const [moved, set] = [await host.createChatAsync(await host.openProjectAsync("beta")), await host.createChatAsync(await host.openProjectAsync("gamma"))];
    for (const place of [chat, moved, set])
      await AccountMovesTests.askAsync(host, place, "one");
    await host.engine.moveTeammatesAsync(new TeammateMoveToParams([bob.id], moved.id, third.id));
    await host.engine.setMemberSettingsAsync(new ChatMemberSettingsParams(set.id, bob.id, new ChatMemberSettings(null, null, null, far.id)));

    await host.engine.moveTeammatesAsync(new TeammateMoveToParams([bob.id], null, spare.id));
    for (const place of [chat, moved, set])
      await AccountMovesTests.askAsync(host, place, "two");

    Assert.areEqual([work.id, work.id, work.id, spare.id, spare.id, far.id].join(), AccountMovesTests.accountsOf(host));
  }

  @TestMethod
  public async movesAChatWithAnotherProviderOfItsOwnToAnAccountOfTheTeammatesList(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, spare, bob } = await AccountMovesTests.arrangeAsync(host);
    const far = await host.createProviderAsync("fake", "Far");
    await AccountMovesTests.askAsync(host, chat, "one");
    await host.engine.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, bob.id, new ChatMemberSettings(null, null, null, far.id)));

    const [result] = await host.engine.moveTeammatesAsync(new TeammateMoveToParams([bob.id], chat.id, spare.id));
    await AccountMovesTests.askAsync(host, chat, "two");

    Assert.areNotEqual(spare.id, (await host.teammates.findAsync(bob.id))?.worksOn?.providerId);
    await host.engine.moveTeammatesAsync(new TeammateMoveToParams([bob.id], null, bob.providerId));
    await AccountMovesTests.askAsync(host, chat, "three");

    Assert.areEqual(spare.id, result?.worksOn?.providerId);
    Assert.areEqual([bob.providerId, spare.id, spare.id].join(), AccountMovesTests.accountsOf(host));
    Assert.areEqual(spare.id, (await host.chats.findMemberAsync(new ChatMemberParams(chat.id, bob.id)))?.worksOn?.providerId);
  }

  @TestMethod
  @TestData("chat")
  @TestData("dialog")
  @TestData("sustain")
  public async dropsAChatsAccountOnceAnotherOneIsChosenInTheDialogOrTheChatOrSustainGoesOff(place: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await AccountMovesTests.arrangeAsync(host);
    const far = await host.createProviderAsync("fake", "Far");
    await AccountMovesTests.askAsync(host, chat, "one");
    await host.engine.moveTeammatesAsync(new TeammateMoveToParams([bob.id], chat.id, spare.id));

    if (place === "dialog")
      await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { providerId: work.id }));
    else if (place === "sustain")
      for (const sustain of [false, true])
        await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { sustain }));
    else
      await host.engine.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, bob.id, new ChatMemberSettings(null, null, null, far.id)));
    await AccountMovesTests.askAsync(host, chat, "two");

    Assert.areEqual([work.id, place === "chat" ? far.id : work.id].join(), AccountMovesTests.accountsOf(host));
  }

  @TestMethod
  @TestData(TeammateMoveRefusal.SustainOff, "off", "Sustain is off for it")
  @TestData(TeammateMoveRefusal.NotListed, "unlisted", "Spare isn't in its Sustain list")
  @TestData(TeammateMoveRefusal.CannotReply, "turned off", "Spare is turned off")
  @TestData(TeammateMoveRefusal.CannotReply, "signed out", "Spare is signed out")
  @TestData(TeammateMoveRefusal.UsedUp, "used up", "Spare is used up and resets")
  @TestData(TeammateMoveRefusal.UsedUp, "used up with no reset", "Spare is used up.")
  public async refusesAnAccountThatCannotTakeTheTeammateSaysWhyAndChangesNothing(reason: TeammateMoveRefusal, state: string, why: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await AccountMovesTests.arrangeAsync(host);
    await AccountMovesTests.askAsync(host, chat, "one");
    if (state === "off")
      await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { sustain: false }));
    else if (state === "unlisted")
      await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { fallbacks: [] }));
    else if (state === "turned off")
      await host.providers.setEnabledAsync(new ProviderEnabledParams(spare.id, false));
    else if (state === "signed out") {
      host.adapter.signInCheck = new SignInCheck(AuthStatus.LoggedOut, null, null, null);
      await host.providers.checkAsync(new ProviderIdParams(spare.id));
    }
    else {
      const ann = await host.teammates.createAsync(new TeammateCreateParams("Ann", "Review", spare.id, Harness.Provider, "fake-small", "low"));
      host.adapter.limits.set(spare.id, new UsageLimit(state === "used up" ? new Date(AccountMovesTests.hour).toISOString() : null));
      await AccountMovesTests.askAsync(host, chat, "one", ann);
    }
    const before = JSON.stringify((await host.teammates.findAsync(bob.id))?.toJson());

    const results: (TeammateMoveResult | undefined)[] = [];
    for (const place of [null, chat.id])
      results.push(...await host.engine.moveTeammatesAsync(new TeammateMoveToParams([bob.id], place, spare.id)));

    for (const result of results) {
      Assert.areEqual(reason, result?.reason);
      Assert.isTrue(result?.message.startsWith(`Bob wasn't moved: ${why}`) ?? false, result?.message);
      Assert.areEqual(state === "used up" ? new Date(AccountMovesTests.hour).toISOString() : null, result?.resetsAt);
    }
    Assert.areEqual(2, results.length);
    Assert.areEqual(before, JSON.stringify((await host.teammates.findAsync(bob.id))?.toJson()));
    Assert.isNull((await host.chats.findMemberAsync(new ChatMemberParams(chat.id, bob.id)))?.worksOn ?? null);
    Assert.areEqual(work.id, host.adapter.requests[0]?.provider?.id);
  }

  @TestMethod
  public async refusesAnAccountOfAKindThatIsGoneOrWithoutAModeWithinTheTeammatesOwn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    AccountMovesTests.mark(host.adapter, ["edit", "read"], ["edit"], ["read"]);
    const other = new FakeProviderAdapter("other");
    AccountMovesTests.mark(other, ["write"], ["write"], []);
    host.registry.register(other);
    const { chat, spare, bob } = await AccountMovesTests.arrangeAsync(host, "other", "read");
    await AccountMovesTests.askAsync(host, chat, "one");

    const unfit = await AccountMovesTests.reasonsAsync(host, bob, chat, spare);
    host.registry.unregister("other");
    const gone = await AccountMovesTests.reasonsAsync(host, bob, chat, spare);

    const unfitLine = "Bob wasn't moved: Spare has no permission mode that allows no more than its own.";
    Assert.areEqual([unfitLine, unfitLine].join("|"), unfit);
    const goneLine = `Bob wasn't moved: Spare ${Resources.sustainKindMissing}.`;
    Assert.areEqual([goneLine, goneLine].join("|"), gone);
  }

  @TestMethod
  public async staysOnAChosenAccountOfAnotherKindAndKeepsItWhereOneChatsModeDoesNotFit(): Promise<void> {
    await using host = await CoreHost.createAsync();
    AccountMovesTests.mark(host.adapter, ["edit", "read"], ["edit"], ["read"]);
    const other = new FakeProviderAdapter("other");
    AccountMovesTests.mark(other, ["write"], ["write"], []);
    host.registry.register(other);
    const { chat, spare, bob } = await AccountMovesTests.arrangeAsync(host, "other", "edit");
    const strict = await host.createChatAsync(await host.openProjectAsync("beta"));
    await AccountMovesTests.askAsync(host, chat, "one");
    await AccountMovesTests.askAsync(host, strict, "one");
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(strict.id, bob.id, "read"));

    const [result] = await host.engine.moveTeammatesAsync(new TeammateMoveToParams([bob.id], null, spare.id));
    await AccountMovesTests.askAsync(host, chat, "two");
    await AccountMovesTests.askAsync(host, strict, "two");
    await AccountMovesTests.askAsync(host, chat, "three");

    const kept = await host.teammates.findAsync(bob.id);
    Assert.isNull(result?.reason ?? null);
    Assert.areEqual("2,3", [other.requests.length, host.adapter.requests.length].join());
    Assert.areEqual([spare.id, true].join(), [kept?.worksOn?.providerId, kept?.worksOnChosen].join());
    Assert.areEqual("Bob goes on with Fake provider · Spare", await AccountMovesTests.notesAsync(host, chat));
  }

  @TestMethod
  public async takesTheEntryOfTheNamedModelWhenAnAccountIsListedOncePerLimit(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, spare, bob } = await AccountMovesTests.arrangeAsync(host);
    AccountMovesTests.splitLimits(host);
    await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { model: "gemini-neon",
      fallbacks: ["gemini-neon", "claude-opus"].map(t => new TeammateFallback(spare.id, t, "low")) }, bob.providerId));

    await host.engine.moveTeammatesAsync(new TeammateMoveToParams([bob.id], null, spare.id, "claude-opus"));
    await AccountMovesTests.askAsync(host, chat, "one");

    Assert.areEqual([spare.id, "claude-opus"].join(), [host.adapter.requests[0]?.provider?.id, host.adapter.requests[0]?.requested.model].join());
  }

  @TestMethod
  public async movesEachTeammateToItsOwnEntryOfTheAccountThoughTheirModelsDiffer(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await AccountMovesTests.arrangeAsync(host);
    const made = await host.teammates.createAsync(new TeammateCreateParams("Ann", null, work.id, Harness.Provider, "model-c", "low"));
    const ann = await host.teammates.updateAsync(TeammateUpdateParams.of(made.id, { sustain: true, fallbacks: [new TeammateFallback(spare.id, null, null)] }));
    await AccountMovesTests.askAsync(host, chat, "one");
    await AccountMovesTests.askAsync(host, chat, "one", ann);

    const there = await host.engine.moveTeammatesAsync(new TeammateMoveToParams([], chat.id, spare.id, "fake-small"));
    await AccountMovesTests.askAsync(host, chat, "two");
    await AccountMovesTests.askAsync(host, chat, "two", ann);
    const back = await host.engine.moveTeammatesAsync(new TeammateMoveToParams([ann.id, bob.id], null, work.id, "model-b"));
    await AccountMovesTests.askAsync(host, chat, "three");
    await AccountMovesTests.askAsync(host, chat, "three", ann);

    Assert.areEqual("null,null,null,null", [...there, ...back].map(t => String(t.reason)).join());
    Assert.areEqual([`${work.id} model-b`, `${work.id} model-c`, `${spare.id} fake-small`, `${spare.id} null`,
      `${work.id} model-b`, `${work.id} model-c`].join(), host.adapter.requests.map(t => `${t.provider?.id} ${t.requested.model}`).join());
  }

  @TestMethod
  public async takesTheDefaultModelsEntryAndLimitWhenTheDefaultModelIsNamed(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { spare, bob } = await AccountMovesTests.arrangeAsync(host);
    AccountMovesTests.splitLimits(host);
    const [ann, cy] = [await host.teammates.createAsync(new TeammateCreateParams("Ann", null, bob.providerId, Harness.Provider, null, null)),
      await host.teammates.createAsync(new TeammateCreateParams("Cy", null, bob.providerId, Harness.Provider, null, null))];
    for (const [teammate, models] of [[bob, ["claude-opus", null]], [ann, ["claude-opus", "gemini-neon"]], [cy, ["claude-opus"]]] as const)
      await host.teammates.updateAsync(TeammateUpdateParams.of(teammate.id, { sustain: true,
        fallbacks: models.map(t => new TeammateFallback(spare.id, t, null)) }));

    const named = await host.engine.moveTeammatesAsync(new TeammateMoveToParams([bob.id, ann.id, cy.id], null, spare.id, null));
    const [first] = await host.engine.moveTeammatesAsync(new TeammateMoveToParams([bob.id], null, spare.id));

    Assert.areEqual(["null null", "gemini-neon null", `undefined ${TeammateMoveRefusal.NotListed}`].join(),
      named.map(t => `${t.worksOn?.model} ${t.reason}`).join());
    Assert.areEqual("claude-opus", first?.worksOn?.model);
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async staysOnTheChosenEntryOnceItIsEditedToAModelOfTheAccountsOtherLimit(isInOneChat: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await AccountMovesTests.arrangeAsync(host);
    AccountMovesTests.splitLimits(host);
    host.adapter.descriptor = ProviderKind.fromJson({ ...host.adapter.descriptor.toJson(), reportsLimits: true });
    host.adapter.models = ["claude-opus", "claude-sonnet", "gemini-neon"];
    const [opus, sonnet, neon] = [new TeammateFallback(spare.id, "claude-opus", "low"), new TeammateFallback(spare.id, "claude-sonnet", "low"),
      new TeammateFallback(spare.id, "gemini-neon", "low")];
    await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { fallbacks: [opus, sonnet] }));
    await AccountMovesTests.askAsync(host, chat, "zero");
    await host.engine.moveTeammatesAsync(new TeammateMoveToParams([bob.id], isInOneChat ? chat.id : null, spare.id, "claude-opus"));
    await AccountMovesTests.askAsync(host, chat, "one");

    const answer = await host.dispatcher.dispatch(new Request("r1", MethodName.TeammateUpdate,
      TeammateUpdateParams.of(bob.id, { fallbacks: [neon, sonnet], fallbackEdits: [new TeammateFallbackEdit(opus, neon)] }).toJson()));
    const saved = isInOneChat ? (await host.chats.findMemberAsync(new ChatMemberParams(chat.id, bob.id)))?.worksOn
      : (await host.teammates.findAsync(bob.id))?.worksOn;
    await host.engine.shutdown();
    const engine = new ChatEngine(host.context, host.projects, host.chats, host.messages, host.approvals, host.providers, host.teammates, host.registry,
      host.events, null, undefined, null, undefined, host.tasks, null, null, null, null, null, null, undefined, undefined, host.timer);
    await engine.sendAsync(new MessageSendParams(chat.id, "@Bob two", null, null, [], [bob.id]));
    await engine.waitForIdle();
    await engine.shutdown();

    Assert.areEqual(String.empty, answer.info?.message ?? String.empty);
    Assert.areEqual("gemini-neon low", `${saved?.model} ${saved?.effort}`);
    Assert.areEqual([`${work.id} model-b`, `${spare.id} claude-opus`, `${spare.id} gemini-neon`].join(),
      host.adapter.requests.map(t => `${t.provider?.id} ${t.requested.model}`).join());
  }

  @TestMethod
  @TestData(false, true)
  @TestData(false, false)
  @TestData(true, true)
  @TestData(true, false)
  public async goesOnWithTheEditedEntryBelowAnotherOfTheSameAccountAndLimit(isInOneChat: boolean, resetsSoonestFirst: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await AccountMovesTests.arrangeAsync(host);
    host.adapter.descriptor = ProviderKind.fromJson({ ...host.adapter.descriptor.toJson(), reportsLimits: true });
    host.adapter.models = ["fake-small", "fake-large"];
    const [active, other, edited] = [["fake-small", "low"], ["fake-large", "low"], ["fake-small", "high"]].map(([model = null, effort = null]) =>
      new TeammateFallback(spare.id, model, effort));
    Assert.isDefined(active);
    Assert.isDefined(other);
    Assert.isDefined(edited);
    await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { fallbacks: [active, other], resetsSoonestFirst }));
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, bob.id));
    await host.engine.moveTeammatesAsync(new TeammateMoveToParams([bob.id], isInOneChat ? chat.id : null, spare.id, "fake-small"));
    await AccountMovesTests.askAsync(host, chat, "one");

    const answer = await host.dispatcher.dispatch(new Request("r1", MethodName.TeammateUpdate,
      TeammateUpdateParams.of(bob.id, { fallbacks: [other, edited], fallbackEdits: [new TeammateFallbackEdit(active, edited)] }).toJson()));
    await AccountMovesTests.askAsync(host, chat, "two");
    await AccountMovesTests.askAsync(host, chat, "three");

    Assert.areEqual(String.empty, answer.info?.message ?? String.empty);
    Assert.areEqual("fake-small low,fake-small high,fake-small high", host.adapter.requests.map(t => `${t.requested.model} ${t.requested.effort}`).join());
    Assert.isFalse(host.adapter.requests.some(t => t.provider?.id === work.id));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async goesOnWithTheEditedEntryWhenTwoEntriesTradeTheirSettingsAndPlaces(isInOneChat: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, spare, bob } = await AccountMovesTests.arrangeAsync(host);
    host.adapter.descriptor = ProviderKind.fromJson({ ...host.adapter.descriptor.toJson(), reportsLimits: true });
    host.adapter.models = ["fake-small", "fake-large"];
    const [active, other] = [new TeammateFallback(spare.id, "fake-small", "low"), new TeammateFallback(spare.id, "fake-large", "low")];
    await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { fallbacks: [active, other] }));
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, bob.id));
    await host.engine.moveTeammatesAsync(new TeammateMoveToParams([bob.id], isInOneChat ? chat.id : null, spare.id, "fake-small"));
    await AccountMovesTests.askAsync(host, chat, "one");
    const before = await host.teammates.findAsync(bob.id);
    Assert.isNotNull(before);

    const params = TeammateUpdateParams.changing(before, { fallbacks: [active, other],
      fallbackEdits: [new TeammateFallbackEdit(other, active), new TeammateFallbackEdit(active, other)] });
    Assert.isNotNull(params);
    const answer = await host.dispatcher.dispatch(new Request("r1", MethodName.TeammateUpdate, params.toJson()));
    await AccountMovesTests.askAsync(host, chat, "two");

    Assert.areEqual(String.empty, answer.info?.message ?? String.empty);
    Assert.areEqual("fake-small low,fake-large low", host.adapter.requests.map(t => `${t.requested.model} ${t.requested.effort}`).join());
  }

  @TestMethod
  public async leavesBothSavedChoicesAsTheyAreWhenAnUpdateNamesAnEntryItsListDoesNotHave(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, spare, bob } = await AccountMovesTests.arrangeAsync(host);
    const [saved, wrong] = [new TeammateFallback(spare.id, "fake-small", "low"), new TeammateFallback(spare.id, "fake-large", "low")];
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, bob.id));
    for (const place of [null, chat.id])
      await host.engine.moveTeammatesAsync(new TeammateMoveToParams([bob.id], place, spare.id));
    const edits = [{ from: saved.toJson(), to: wrong.toJson() }];

    const codes: (string | undefined)[] = [];
    for (const changes of [{ name: "Bea" }, { fallbacks: [saved.toJson()] }]) {
      const params = { teammateId: bob.id, ...changes, fallbackEdits: edits };
      codes.push((await host.dispatcher.dispatch(new Request("r1", MethodName.TeammateUpdate, params))).info?.name);
    }

    const now = await host.teammates.findAsync(bob.id);
    const member = await host.chats.findMemberAsync(new ChatMemberParams(chat.id, bob.id));
    Assert.areEqual([ErrorCode.InvalidParams, ErrorCode.InvalidParams].join(), codes.join());
    Assert.areEqual("Bob,fake-small,fake-small", [now?.name, now?.worksOn?.model, member?.worksOn?.model].join());
  }

  @TestMethod
  public async countsTheOtherLimitOfAUsedUpChosenAccountAsNoChoice(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, spare, bob } = await AccountMovesTests.arrangeAsync(host);
    AccountMovesTests.splitLimits(host);
    const fallbacks = ["gemini-neon", "claude-opus"].map(t => new TeammateFallback(spare.id, t, "low"));
    await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { fallbacks }));
    await host.engine.moveTeammatesAsync(new TeammateMoveToParams([bob.id], null, spare.id, "gemini-neon"));
    await AccountMovesTests.askAsync(host, chat, "one");
    const chosen = await host.teammates.findAsync(bob.id);
    const reset = new Date(host.timer.now() + AccountMovesTests.hour).toISOString();
    host.planUsage.record("fake", spare.id, [new PlanWindow(PlanWindowName.Weekly, 100, reset, null, null, false, null, "gemini")], new Date(0).toISOString());

    await AccountMovesTests.askAsync(host, chat, "two");

    const next = await host.teammates.findAsync(bob.id);
    Assert.areEqual("gemini-neon true,claude-opus false", [chosen, next].map(t => `${t?.worksOn?.model} ${t?.worksOnChosen}`).join());
    Assert.areEqual("gemini-neon,claude-opus", host.adapter.requests.map(t => t.requested.model).join());
  }

  @TestMethod
  @TestData("unlisted", false)
  @TestData("unlisted", true)
  @TestData("list emptied", false)
  @TestData("list emptied", true)
  @TestData("deleted", false)
  @TestData("deleted", true)
  @TestData("turned off", false)
  @TestData("turned off", true)
  @TestData("signed out", false)
  @TestData("signed out", true)
  public async endsAChoiceThatCannotBeTakenAnyMoreAndStaysOnTheAccountItGoesOnWith(state: string, isInOneChat: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await AccountMovesTests.arrangeAsync(host);
    const third = await host.createProviderAsync("fake", "Third");
    const isEmptied = state === "list emptied";
    const [there, next] = [new TeammateFallback(spare.id, "fake-small", "low"), new TeammateFallback(third.id, "fake-small", "low")];
    await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { fallbacks: [there, next] }));
    await AccountMovesTests.askAsync(host, chat, "one");
    await host.engine.moveTeammatesAsync(new TeammateMoveToParams([bob.id], isInOneChat ? chat.id : null, spare.id));
    await AccountMovesTests.askAsync(host, chat, "two");
    if (state === "unlisted" || isEmptied)
      await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { fallbacks: isEmptied ? [] : [next] }));
    else if (state === "deleted")
      await host.engine.deleteProviderAsync(new ProviderIdParams(spare.id));
    else if (state === "turned off")
      await host.providers.setEnabledAsync(new ProviderEnabledParams(spare.id, false));
    else {
      host.adapter.signInCheck = new SignInCheck(AuthStatus.LoggedOut, null, null, null);
      await host.providers.checkAsync(new ProviderIdParams(spare.id));
    }
    if (!isEmptied)
      host.adapter.limits.set(work.id, new UsageLimit(new Date(host.timer.now() + AccountMovesTests.hour).toISOString()));

    await AccountMovesTests.askAsync(host, chat, "three");
    host.adapter.limits.delete(work.id);
    host.timer.jump(AccountMovesTests.hour + 1);
    if (isEmptied)
      await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { fallbacks: [there, next] }));
    await AccountMovesTests.askAsync(host, chat, "four");

    const kept = await host.teammates.findAsync(bob.id);
    const accounts = AccountMovesTests.accountsOf(host);
    const last = isEmptied ? work.id : third.id;
    Assert.isTrue(accounts.startsWith([work.id, spare.id].join()), accounts);
    Assert.isTrue(accounts.endsWith([last, last].join()), accounts);
    Assert.areEqual([last, false].join(), [kept?.worksOn?.providerId, kept?.worksOnChosen].join());
    Assert.isNull((await host.chats.findMemberAsync(new ChatMemberParams(chat.id, bob.id)))?.worksOn ?? null);
  }

  @TestMethod
  @TestData("moved")
  @TestData("cleared")
  public async keepsAChatsChoiceChangedWhileAReplyDropsTheOneBeforeIt(change: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, work, spare, bob } = await AccountMovesTests.arrangeAsync(host);
    const third = await host.createProviderAsync("fake", "Third");
    const [ended, next] = [new TeammateFallback(spare.id, "fake-small", "low"), new TeammateFallback(third.id, "fake-small", "low")];
    await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { fallbacks: [ended, next] }));
    await AccountMovesTests.askAsync(host, chat, "one");
    await host.providers.setEnabledAsync(new ProviderEnabledParams(spare.id, false));
    const place = new ChatMemberParams(chat.id, bob.id);
    const findMemberAsync = host.chats.findMemberAsync.bind(host.chats);
    const setMemberWorksOnAsync = host.chats.setMemberWorksOnAsync.bind(host.chats);
    const isMoved = change === "moved";
    let [isChanging, isDropped] = [false, false];
    host.chats.findMemberAsync = async (params, transaction) => {
      if (isChanging || isDropped || !Object.isUndefined(transaction))
        return findMemberAsync(params, transaction);
      isChanging = true;
      await setMemberWorksOnAsync(place, ended);
      const before = await findMemberAsync(params);
      if (isMoved)
        await host.engine.moveTeammatesAsync(new TeammateMoveToParams([bob.id], chat.id, third.id));
      else
        await setMemberWorksOnAsync(place, null);
      isChanging = false;
      return before;
    };
    host.chats.setMemberWorksOnAsync = async (params, entry, transaction) => {
      isDropped ||= !isChanging;
      return setMemberWorksOnAsync(params, entry, transaction);
    };

    await AccountMovesTests.askAsync(host, chat, "two");
    host.chats.findMemberAsync = findMemberAsync;
    host.chats.setMemberWorksOnAsync = setMemberWorksOnAsync;
    const kept = await host.chats.findMemberAsync(place);
    await AccountMovesTests.askAsync(host, chat, "three");

    Assert.areEqual(isMoved ? third.id : null, kept?.worksOn?.providerId ?? null);
    Assert.isFalse(isDropped);
    Assert.areEqual([work.id, work.id, isMoved ? third.id : work.id].join(), AccountMovesTests.accountsOf(host));
  }

  @TestMethod
  public async keepsEveryPermissionModeAndTheTeammatesOwnSettingsAndTellsTheWindows(): Promise<void> {
    await using host = await CoreHost.createAsync();
    AccountMovesTests.mark(host.adapter, ["edit", "read"], ["edit"], ["read"]);
    const { chat, spare, bob } = await AccountMovesTests.arrangeAsync(host, "fake", "edit");
    const strict = await host.createChatAsync(await host.openProjectAsync("beta"));
    await AccountMovesTests.askAsync(host, chat, "one");
    await AccountMovesTests.askAsync(host, strict, "one");
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(strict.id, bob.id, "read"));
    const before = await AccountMovesTests.settingsAsync(host, bob, [chat, strict]);
    const told = host.listener.events.filter(t => t.name === EventName.StateInvalidated).length;

    for (const place of [null, strict.id])
      await host.dispatcher.dispatch(new Request("r1", MethodName.TeammateMoveTo, new TeammateMoveToParams([bob.id], place, spare.id).toJson()));
    const toldAfter = host.listener.events.filter(t => t.name === EventName.StateInvalidated).length;
    await AccountMovesTests.askAsync(host, chat, "two");
    await AccountMovesTests.askAsync(host, strict, "two");

    Assert.areEqual(before, await AccountMovesTests.settingsAsync(host, bob, [chat, strict]));
    Assert.areEqual(2, toldAfter - told);
    Assert.areEqual([["edit", spare.id], ["read", spare.id]].join(), host.adapter.requests.slice(-2).map(t => [t.requested.mode, t.provider?.id]).join());
  }

  @TestMethod
  public async refusesTheWholeCallForAnUnknownAccountTeammateOrChatAndATeammateOutsideTheChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, spare, bob } = await AccountMovesTests.arrangeAsync(host);
    const codes: string[] = [];

    for (const params of [new TeammateMoveToParams([bob.id], null, "gone"), new TeammateMoveToParams([bob.id, "gone"], null, spare.id),
      new TeammateMoveToParams([bob.id], "gone", spare.id), new TeammateMoveToParams([bob.id], chat.id, spare.id)])
      codes.push((await Assert.throwsAsync(() => host.engine.moveTeammatesAsync(params), ServiceException)).info.name);

    Assert.areEqual([ErrorCode.NotFound, ErrorCode.NotFound, ErrorCode.NotFound, ErrorCode.InvalidParams].join(), codes.join());
    Assert.isNull((await host.teammates.findAsync(bob.id))?.worksOn ?? null);
  }

  private static async arrangeAsync(host: CoreHost, kind: string = "fake", mode: string | null = null): Promise<IArrangedMoves> {
    const chat = await host.createChatAsync();
    const work = await host.createProviderAsync("fake", "Work");
    const spare = await host.createProviderAsync(kind, "Spare");
    const params = new TeammateCreateParams("Bob", "Implement carefully", work.id, Harness.Provider, "model-b", "low", null, mode);
    const created = await host.teammates.createAsync(params);
    const fallbacks = [new TeammateFallback(spare.id, "fake-small", "low")];
    const bob = await host.teammates.updateAsync(TeammateUpdateParams.of(created.id, { sustain: true, fallbacks }));
    return { chat, work, spare, bob };
  }

  private static splitLimits(host: CoreHost): void {
    host.adapter.descriptor = ProviderKind.fromJson({ ...host.adapter.descriptor.toJson(), limitPools: [
      { id: "gemini", displayName: "Gemini", modelPrefix: "gemini-" }, { id: "3p", displayName: "Claude and GPT", modelPrefix: "" }] });
  }

  private static async reasonsAsync(host: CoreHost, teammate: Teammate, chat: Chat, provider: Provider): Promise<string> {
    const reasons: string[] = [];
    for (const place of [null, chat.id])
      reasons.push(...(await host.engine.moveTeammatesAsync(new TeammateMoveToParams([teammate.id], place, provider.id))).map(t => t.message));
    return reasons.join("|");
  }

  private static async settingsAsync(host: CoreHost, teammate: Teammate, chats: readonly Chat[]): Promise<string> {
    const now = await host.teammates.findAsync(teammate.id);
    const modes: (string | null)[] = [];
    for (const chat of chats)
      modes.push(...(await host.chats.listMembersAsync(new ChatIdParams(chat.id))).map(t => t.mode));
    return JSON.stringify([now?.mode, now?.providerId, now?.model, now?.effort, now?.fallbacks.map(t => t.toJson()), modes]);
  }

  private static mark(adapter: FakeProviderAdapter, ids: readonly string[], editsUnasked: readonly string[], readOnly: readonly string[]): void {
    adapter.modeIds = ids;
    adapter.editsUnaskedModes = editsUnasked;
    adapter.readOnlyModes = readOnly;
  }

  private static async askAsync(host: CoreHost, chat: Chat, text: string, teammate: Teammate | null = null): Promise<void> {
    const asked = teammate ?? (await host.teammates.listAsync()).find(t => t.name === "Bob");
    Assert.isDefined(asked);
    await host.engine.sendAsync(new MessageSendParams(chat.id, `@${asked.name} ${text}`, null, null, [], [asked.id]));
    await host.engine.waitForIdle();
  }

  private static accountsOf(host: CoreHost): string {
    return host.adapter.requests.map(t => t.provider?.id).join();
  }

  private static async notesAsync(host: CoreHost, chat: Chat): Promise<string> {
    return (await host.messages.listAsync(new MessageListParams(chat.id, null))).flatMap(t => t.details)
      .filter(t => t.kind === DetailKind.Note && t.text.includes("goes")).map(t => t.text).join("|");
  }
}
