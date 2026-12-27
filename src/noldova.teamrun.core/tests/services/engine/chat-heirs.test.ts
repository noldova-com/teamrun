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
import { ChatHeirs, ParticipantContext, Resources, type SessionChangedLine, UsedTeammates } from "@noldova/teamrun.core";
import {
  type Chat, ChatCreateParams, ChatIdParams, ChatInheritance, type ChatMember, ChatMemberModeParams, ChatMemberParams, ChatResponder, ChatResponderParams, DetailKind, EventName, ForkedSession, Harness, Message, MessageAuthor, MessageDetail,
  MessageListParams, MessageSender, MessageSendParams, MessageStatus, ObservedSettings, type Provider, Provenance, RequestedSettings, type Teammate, TeammateCreateParams, TeammateIdParams, TeammateMention
} from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { FakeProviderAdapter } from "../../fixtures/fake-provider-adapter.fixture.js";
import { OldChat } from "../../fixtures/old-chat.fixture.js";

class FarProviders {
  public readonly work: Provider;
  public readonly far: Provider;

  public constructor(work: Provider, far: Provider) {
    this.work = work;
    this.far = far;
  }
}

@TestClass
export class ChatHeirsTests {
  @TestMethod
  public async goesOnWithTheMemberThePersonMentionedLast(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const work = await host.createProviderAsync();
    const [alice, ben, cleo] = [await ChatHeirsTests.teammateAsync(host, "Alice", work), await ChatHeirsTests.teammateAsync(host, "Ben", work),
      await ChatHeirsTests.teammateAsync(host, "Cleo", work)];
    const chat = await OldChat.createAsync(host, new ChatInheritance(null, null));
    for (const teammate of [alice, ben, cleo])
      await host.chats.addMemberAsync(new ChatMemberParams(chat.id, teammate.id));
    await host.messages.insertAsync(ChatHeirsTests.asked(chat, 0, [cleo]));
    await host.messages.insertAsync(ChatHeirsTests.asked(chat, 1, [ben, alice]));
    await host.messages.insertAsync(ChatHeirsTests.asked(chat, 2, [ben], new MessageSender("another", cleo.id, "Cleo")));
    await host.messages.insertAsync(ChatHeirsTests.asked(chat, Resources.mentionsSearched * 2, []));

    const [first, second] = await Promise.all([ChatHeirsTests.heirs(host).goOnAsync(chat.id), ChatHeirsTests.heirs(host).goOnAsync(chat.id)]);
    await host.chats.removeMemberAsync(new ChatMemberParams(chat.id, alice.id));

    Assert.areEqual(`${alice.id} ${alice.id}`, `${first?.responder?.teammateId} ${second?.responder?.teammateId}`);
    Assert.isNull(first?.inheritance ?? null);
    Assert.areEqual(chat.updatedAt, first?.updatedAt);
    await OldChat.leaveAsync(host, chat, new ChatInheritance(null, null));
    Assert.areEqual(ben.id, (await ChatHeirsTests.heirs(host).goOnAsync(chat.id))?.responder?.teammateId);
  }

  @TestMethod
  public async goesOnWithTheTeammateUsedLastWhoWasNotRemovedFromTheChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const work = await host.createProviderAsync();
    const [alice, ben, cleo] = [await ChatHeirsTests.teammateAsync(host, "Alice", work), await ChatHeirsTests.teammateAsync(host, "Ben", work),
      await ChatHeirsTests.teammateAsync(host, "Cleo", work)];
    const used = new UsedTeammates(host.context);
    Assert.areEqual([cleo.id, ben.id, alice.id].join(), (await used.listAsync()).join());
    const noted = [alice, ben, cleo, cleo].map(t => host.context.database.connection.runInTransactionAsync(u => used.noteAsync(t.id, u)));
    Assert.areEqual([[alice, cleo, ben], [ben, alice, cleo], [cleo, ben, alice], []].map(t => t.map(u => u.id).join()).join("|"),
      (await Promise.all(noted)).map(t => t.join()).join("|"));
    await host.teammates.deleteAsync(new TeammateIdParams(cleo.id));
    Assert.areEqual([ben.id, alice.id].join(), (await used.listAsync()).join());
    const chats = [await OldChat.createAsync(host, new ChatInheritance(null, null)), await OldChat.createAsync(host, new ChatInheritance(null, null)),
      await OldChat.createAsync(host, new ChatInheritance(null, null))];
    for (const [index, chat] of chats.entries())
      for (const teammate of [ben, alice].slice(0, index)) {
        await host.chats.addMemberAsync(new ChatMemberParams(chat.id, teammate.id));
        await host.chats.removeMemberAsync(new ChatMemberParams(chat.id, teammate.id));
      }

    const heirs: (string | null)[] = [];
    for (const chat of chats)
      heirs.push((await ChatHeirsTests.heirs(host).goOnAsync(chat.id))?.responder?.teammateId ?? null);

    Assert.areEqual([ben.id, alice.id, "none"].join(), heirs.map(t => t ?? "none").join());
    Assert.isNotNull((await host.chats.findAsync(chats[2]?.id ?? String.empty))?.inheritance ?? null);
    Assert.areEqual(1, (await host.chats.listMembersAsync(new ChatIdParams(chats[0]?.id ?? String.empty))).length);
  }

  @TestMethod
  public async givesAChatWithNoHeirToTheTeammateThePersonChoosesAndLeavesItToTheHeirItHas(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare] = [await host.createProviderAsync("fake", "Work"), await host.createProviderAsync("fake", "Spare")];
    const alice = await ChatHeirsTests.teammateAsync(host, "Alice", work);
    const left = new ChatInheritance(new RequestedSettings("fake", "fake-large", "high"), spare.id);
    const [chosen, unknown, mentioned] = [await OldChat.createAsync(host, left), await OldChat.createAsync(host, left), await OldChat.createAsync(host, left)];
    for (const chat of [chosen, unknown, mentioned]) {
      await host.chats.addMemberAsync(new ChatMemberParams(chat.id, alice.id));
      await host.chats.removeMemberAsync(new ChatMemberParams(chat.id, alice.id));
    }
    const ben = await ChatHeirsTests.teammateAsync(host, "Ben", work);
    const inherited = await OldChat.createAsync(host, left);
    for (const chat of [chosen, unknown, mentioned]) {
      await host.chats.addMemberAsync(new ChatMemberParams(chat.id, ben.id));
      await host.chats.removeMemberAsync(new ChatMemberParams(chat.id, ben.id));
    }

    const none = await ChatHeirsTests.heirs(host).goOnAsync(unknown.id, "missing");
    await host.engine.setResponderAsync(new ChatResponderParams(inherited.id, new ChatResponder(alice.id), true));
    await host.engine.setResponderAsync(new ChatResponderParams(chosen.id, new ChatResponder(alice.id), true));
    await host.engine.sendAsync(new MessageSendParams(mentioned.id, "@Alice Hi", null, null, [], [alice.id]));
    await host.engine.waitForIdle();

    Assert.isNotNull(none?.inheritance ?? null);
    const members = await Promise.all([[chosen, alice], [mentioned, alice], [inherited, ben]].map(([chat, teammate]) =>
      host.chats.findMemberAsync(new ChatMemberParams(chat?.id ?? String.empty, teammate?.id ?? String.empty))));
    Assert.areEqual([1, 2, 3].map(() => `fake-large ${spare.id}`).join(), members.map(t => `${t?.settings?.model} ${t?.settings?.providerId}`).join());
    const chats = await Promise.all([chosen, mentioned, inherited].map(t => host.chats.findAsync(t.id)));
    Assert.areEqual(["true", "true", "true"].join(), chats.map(t => String(Object.isNull(t?.inheritance ?? null))).join());
    Assert.areEqual([alice.id, alice.id, alice.id].join(), chats.map(t => t?.responder?.teammateId).join());
  }

  @TestMethod
  public async neverGivesAChatToATeammateMadeForOneCheck(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const work = await host.createProviderAsync();
    const check = await host.teammates.createAsync(new TeammateCreateParams("Live check", null, work.id, Harness.Provider, null, null, null, null, null, [], false, [],
      true, true));
    const chat = await OldChat.createAsync(host, new ChatInheritance(null, null));
    const own = await host.engine.createChatAsync(new ChatCreateParams(null, "Live check", check.id));

    await host.engine.sendAsync(new MessageSendParams(own.id, "Hi", null, null));
    await host.engine.waitForIdle();
    const held = await ChatHeirsTests.heirs(host).goOnAsync(chat.id);
    const alice = await ChatHeirsTests.teammateAsync(host, "Alice", work);

    Assert.areEqual(check.id, own.responder?.teammateId);
    Assert.areEqual("Completed", (await host.messages.listAsync(new MessageListParams(own.id, null))).at(-1)?.status);
    Assert.isNotNull(held?.inheritance ?? null);
    Assert.areEqual(alice.id, (await new UsedTeammates(host.context).listAsync()).join());
    Assert.areEqual(alice.id, (await ChatHeirsTests.heirs(host).goOnAsync(chat.id))?.responder?.teammateId);
  }

  @TestMethod
  public async leavesEveryOtherChatAsItIs(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await ChatHeirsTests.teammateAsync(host, "Alice", await host.createProviderAsync());
    const chat = await host.createChatAsync();

    Assert.areEqual(JSON.stringify(chat.toJson()), JSON.stringify((await ChatHeirsTests.heirs(host).goOnAsync(chat.id))?.toJson()));
    Assert.isNull(await ChatHeirsTests.heirs(host).goOnAsync("missing"));
  }

  @TestMethod
  @TestData(null, "own-session", false)
  @TestData("session-1", "session-1", true)
  @TestData("own-session", "own-session", false)
  public async endsTheHeirsOwnSessionOnlyForTheChatsAndSaysSo(left: string | null, expected: string, isLogged: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const work = await host.createProviderAsync();
    const alice = await ChatHeirsTests.teammateAsync(host, "Alice", work);
    const requested = new RequestedSettings("fake", "fake-large", "high");
    const chat = await OldChat.createAsync(host, new ChatInheritance(requested, work.id));
    const params = new ChatMemberParams(chat.id, alice.id);
    await host.chats.addMemberAsync(params);
    await host.chats.setMemberSessionAsync(params, "own-session", true, work.id);
    if (!Object.isNull(left))
      await host.messages.insertAsync(ChatHeirsTests.answered(chat, 1, requested, work.id, left));

    const lines: string[] = [];
    const member = await ChatHeirsTests.memberAfterAsync(host, chat, alice, lines);

    Assert.areEqual(isLogged ? Resources.formatSessionTakenOver("Alice", true) : String.empty, lines.join("|"));
    Assert.areEqual(`fake-large high null ${expected} ${work.id}`, ChatHeirsTests.describe(member));
    const line = Resources.formatSessionEnded(chat.id, alice.id, "own-session", Resources.sessionInheritedReason);
    Assert.areEqual(isLogged, host.log.lines.includes(line));
  }

  @TestMethod
  public async leavesALineInTheChatOnceTheTeammateHasItAndTellsTheWindows(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const work = await host.createProviderAsync();
    const alice = await ChatHeirsTests.teammateAsync(host, "Alice", work);
    const requested = new RequestedSettings("fake", "fake-large", "high");
    const chat = await OldChat.createAsync(host, new ChatInheritance(requested, work.id));
    const params = new ChatMemberParams(chat.id, alice.id);
    await host.chats.addMemberAsync(params);
    await host.chats.setMemberSessionAsync(params, "own-session", true, work.id);
    await host.messages.insertAsync(ChatHeirsTests.answered(chat, 1, requested, work.id, "session-1"));
    const told: string[] = [];
    host.events.subscribe({
      onEvent: event => {
        if (event.name === EventName.MessageCreated)
          told.push(Message.fromJson(event.payload).id);
      }
    });

    await host.engine.goOnAsync(chat.id);
    await host.engine.goOnAsync(chat.id);

    const lines = (await host.messages.listAsync(new MessageListParams(chat.id, null))).filter(t => t.author === MessageAuthor.TeamRun);
    Assert.areEqual(Resources.formatSessionTakenOver("Alice", true), lines.flatMap(t => t.details.map(d => d.text)).join("|"));
    Assert.areEqual(lines.map(t => t.id).join(","), told.join(","));
  }

  @TestMethod
  @TestData(false, "null null")
  @TestData(true, "there work")
  public async putsTheHeirsOwnSessionOnAnotherAccountAside(isKeptThere: boolean, expected: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare] = [await host.createProviderAsync("fake", "Work"), await host.createProviderAsync("fake", "Spare")];
    const alice = await ChatHeirsTests.teammateAsync(host, "Alice", work);
    const chat = await OldChat.createAsync(host, new ChatInheritance(new RequestedSettings("fake", "fake-large", "high"), work.id));
    const params = new ChatMemberParams(chat.id, alice.id);
    await host.chats.addMemberAsync(params);
    if (isKeptThere)
      await host.chats.setMemberSessionAsync(params, "there", true, work.id);
    await host.chats.setMemberSessionAsync(params, "own-session", true, spare.id);

    const lines: string[] = [];
    const member = await ChatHeirsTests.memberAfterAsync(host, chat, alice, lines);

    Assert.areEqual(Resources.formatSessionTakenOver("Alice", isKeptThere), lines.join("|"));
    Assert.areEqual(expected, `${member?.nativeSessionId} ${member?.sessionProviderId === work.id ? "work" : member?.sessionProviderId}`);
    Assert.areEqual("own-session", member?.keptSessionOn(spare.id));
    Assert.isFalse(host.log.lines.some(t => t.includes(Resources.sessionInheritedReason)));
  }

  @TestMethod
  public async givesTheChatsProviderSettingsAndSessionToTheHeirInThisChatOnly(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare] = [await host.createProviderAsync("fake", "Work"), await host.createProviderAsync("fake", "Spare")];
    const alice = await ChatHeirsTests.teammateAsync(host, "Alice", work);
    const requested = new RequestedSettings("fake", "fake-large", "high");
    const there = await OldChat.createAsync(host, new ChatInheritance(requested, spare.id));
    const own = await OldChat.createAsync(host, new ChatInheritance(requested, work.id));
    const unchosen = await OldChat.createAsync(host, new ChatInheritance(null, null));
    await host.messages.insertAsync(ChatHeirsTests.answered(there, 1, requested, spare.id, "session-1"));
    await host.messages.insertAsync(ChatHeirsTests.answered(unchosen, 1, requested, spare.id, "session-2"));

    const members: string[] = [];
    for (const chat of [there, own, unchosen])
      members.push(ChatHeirsTests.describe(await ChatHeirsTests.memberAfterAsync(host, chat, alice)));

    Assert.areEqual([`fake-large high ${spare.id} session-1 ${spare.id}`, "fake-large high null null null", `fake-large high ${spare.id} session-2 ${spare.id}`].join("|"), members.join("|"));
    Assert.areEqual(work.id, (await host.teammates.findAsync(alice.id))?.providerId);
  }

  @TestMethod
  @TestData("high", "fast", "fake-large", null, null, false, "null null true true")
  @TestData("high", null, "fake-large", null, null, false, "null null true false")
  @TestData(null, "fast", "fake-large", null, null, false, "null null false true")
  @TestData("high", "fast", "fake-large", "low", "slow", false, "low slow false false")
  @TestData("high", "fast", null, null, null, false, "null null false false")
  @TestData("high", "fast", "fake-large", null, null, true, "null null false false")
  public async keepsTheModelsOwnEffortAndSpeedWhereTheTeammateHasOthers(ownEffort: string | null, ownSpeed: string | null, model: string | null,
    effort: string | null, speed: string | null, isElsewhere: boolean, expected: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare] = [await host.createProviderAsync("fake", "Work"), await host.createProviderAsync("fake", "Spare")];
    const alice = await host.teammates.createAsync(new TeammateCreateParams("Alice", "Helps.", work.id, Harness.Provider, "fake-small", ownEffort, ownSpeed));
    const chat = await OldChat.createAsync(host, new ChatInheritance(new RequestedSettings("fake", model, effort, speed), isElsewhere ? spare.id : work.id));

    const settings = (await ChatHeirsTests.memberAfterAsync(host, chat, alice))?.settings;

    Assert.areEqual(expected, [settings?.effort, settings?.speed, settings?.usesDefaultEffort, settings?.usesDefaultSpeed].map(String).join(" "));
  }

  @TestMethod
  public async keepsTheProviderAndSettingsOfTheChatsLastReplyThoughItWasStopped(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare] = [await host.createProviderAsync("fake", "Work"), await host.createProviderAsync("fake", "Spare")];
    const bob = await ChatHeirsTests.teammateAsync(host, "Bob", work);
    const alice = await ChatHeirsTests.teammateAsync(host, "Alice", work);
    const requested = new RequestedSettings("fake", "fake-large", "high");
    const only = await OldChat.createAsync(host, new ChatInheritance(null, null));
    const later = await OldChat.createAsync(host, new ChatInheritance(null, null));
    const stopped = (chat: Chat, sequence: number): Message => ChatHeirsTests.answered(chat, sequence, requested, spare.id, "session-2")
      .withStatus(MessageStatus.Cancelled, ChatHeirsTests.at(sequence));
    await host.messages.insertAsync(stopped(only, 1));
    await host.messages.insertAsync(ChatHeirsTests.answered(later, 1, new RequestedSettings("fake", null, null), work.id, "session-1"));
    await host.messages.insertAsync(stopped(later, 3));
    await host.messages.insertAsync(new Message("bobs", later.id, 4, MessageAuthor.Provider, null, MessageStatus.Cancelled, [],
      ChatHeirsTests.provenance(new RequestedSettings("fake", null, null), work.id, null), ChatHeirsTests.at(4), null, ChatHeirsTests.at(4), [], bob.id, "Bob"));

    const members = [await ChatHeirsTests.memberAfterAsync(host, only, alice), await ChatHeirsTests.memberAfterAsync(host, later, alice)];

    Assert.areEqual([spare.id, spare.id].map(t => `fake-large high ${t}`).join("|"),
      members.map(t => [t?.settings?.model, t?.settings?.effort, t?.settings?.providerId].join(" ")).join("|"));
  }

  @TestMethod
  public async takesOverAResetAndAForkOfARewind(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const work = await host.createProviderAsync();
    const alice = await ChatHeirsTests.teammateAsync(host, "Alice", work);
    const requested = new RequestedSettings("fake", null, null);
    const fork = new ForkedSession("fake", work.id, "fork-1", "turn-1");
    const reset = await OldChat.createAsync(host, new ChatInheritance(requested, work.id, true));
    const forked = await OldChat.createAsync(host, new ChatInheritance(requested, work.id, false, fork));
    const elsewhere = await OldChat.createAsync(host, new ChatInheritance(requested, work.id, false, new ForkedSession("fake", "missing", "fork-2")));
    for (const chat of [reset, forked, elsewhere])
      await host.messages.insertAsync(ChatHeirsTests.answered(chat, 1, requested, work.id, "session-1"));

    const members = [await ChatHeirsTests.memberAfterAsync(host, reset, alice), await ChatHeirsTests.memberAfterAsync(host, forked, alice),
      await ChatHeirsTests.memberAfterAsync(host, elsewhere, alice)];

    Assert.areEqual("null,fork-1,session-1", members.map(t => String(t?.nativeSessionId)).join());
    Assert.areEqual([null, fork.withOrigin("session-1"), null].map(t => JSON.stringify(t?.toJson() ?? null)).join(),
      members.map(t => JSON.stringify(t?.forkedSession?.toJson() ?? null)).join());
  }

  @TestMethod
  public async forksASessionOfAnOldChatWithoutAReply(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const work = await host.createProviderAsync();
    const alice = await ChatHeirsTests.teammateAsync(host, "Alice", work);
    const fork = new ForkedSession("fake", work.id, "fork-1");
    const chat = await OldChat.createAsync(host, new ChatInheritance(new RequestedSettings("fake", null, null), work.id, false, fork));

    const member = await ChatHeirsTests.memberAfterAsync(host, chat, alice);

    Assert.areEqual("fork-1 null", `${member?.forkedSession?.nativeSessionId} ${member?.forkedSession?.origin}`);
  }

  @TestMethod
  public async letsOtherWorkRunBetweenTheStretchesItSearches(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const alice = await ChatHeirsTests.teammateAsync(host, "Alice", await host.createProviderAsync());
    const chat = await OldChat.createAsync(host, new ChatInheritance(null, null));
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, alice.id));
    await host.messages.insertAsync(ChatHeirsTests.asked(chat, Resources.mentionsSearched * 40, []));
    let [searching, turns] = [true, 0];
    const count = (): void => {
      turns++;
      if (searching)
        setImmediate(count);
    };
    setImmediate(count);

    const mentioned = await host.messages.findLastMentionedAsync(chat.id);
    searching = false;

    Assert.isNull(mentioned);
    Assert.isTrue(turns >= 40, `${turns} turns`);
  }

  @TestMethod
  public async looksOnceForTwoWhoAskAtTheSameTime(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const alice = await ChatHeirsTests.teammateAsync(host, "Alice", await host.createProviderAsync());
    const chat = await OldChat.createAsync(host, new ChatInheritance(null, null));
    const heirs = ChatHeirsTests.heirs(host);

    const [first, second] = await Promise.all([heirs.goOnAsync(chat.id), heirs.goOnAsync(chat.id)]);

    Assert.areEqual(alice.id, first?.responder?.teammateId);
    Assert.isTrue(first === second);
  }

  @TestMethod
  public async notesATeammateAsUsedLastWhereNoneWasNotedBefore(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const alice = await ChatHeirsTests.teammateAsync(host, "Alice", await host.createProviderAsync());
    const connection = host.context.database.connection;
    await connection.executeAsync(new SqlQuery("DELETE FROM preferences WHERE name = ?", [Resources.usedTeammatesPreference]));
    const used = new UsedTeammates(host.context);

    const noted = await connection.runInTransactionAsync(t => used.noteAsync(alice.id, t));

    Assert.areEqual(alice.id, noted.join());
    Assert.areEqual(alice.id, (await used.listAsync()).join());
  }

  @TestMethod
  public async letsAnHeirWhoseProviderIsGoneOnlyRead(): Promise<void> {
    await using host = await CoreHost.createAsync();
    ChatHeirsTests.giveModes(host.adapter, "ask", "look", "all");
    host.registry.register(new FakeProviderAdapter("cloud"));
    const [work, far] = [await host.createProviderAsync(), await host.createProviderAsync("cloud", "Far")];
    const alice = await ChatHeirsTests.teammateAsync(host, "Alice", far, "all");
    host.registry.unregister("cloud");
    const chat = await OldChat.createAsync(host, new ChatInheritance(new RequestedSettings("fake", null, null, null, "all"), work.id));

    Assert.areEqual("look", (await ChatHeirsTests.memberAfterAsync(host, chat, alice))?.mode);
  }

  @TestMethod
  public async findsTheSessionAmongTheChatsNewestMessagesOnly(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const work = await host.createProviderAsync();
    const alice = await ChatHeirsTests.teammateAsync(host, "Alice", work);
    const requested = new RequestedSettings("fake", null, null);
    const sessions: string[] = [];
    for (const last of [Resources.sessionSearched, Resources.sessionSearched + 1]) {
      const chat = await OldChat.createAsync(host, new ChatInheritance(requested, work.id));
      await host.messages.insertAsync(ChatHeirsTests.answered(chat, 1, requested, work.id, "session-1"));
      await host.messages.insertAsync(ChatHeirsTests.asked(chat, last, []));
      sessions.push(String((await ChatHeirsTests.memberAfterAsync(host, chat, alice))?.nativeSessionId));
    }

    Assert.areEqual("session-1,null", sessions.join());
  }

  @TestMethod
  @TestData(null, null, "all", "ask")
  @TestData(null, null, null, "ask")
  @TestData(null, null, "look", "look")
  @TestData("all", null, null, "ask")
  @TestData("gone", null, "all", "look")
  @TestData("all", null, "gone", "look")
  @TestData("look", null, "all", "look")
  @TestData("all", null, "ask", "ask")
  @TestData("all", "look", "all", "look")
  @TestData("look", "all", "all", "all")
  @TestData("gone", null, "gone", "look")
  public async neverAllowsTheHeirMoreThanThePersonGaveIt(own: string | null, inChat: string | null, inherited: string | null, expected: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    ChatHeirsTests.giveModes(host.adapter, "ask", "look", "all");
    const work = await host.createProviderAsync();
    const alice = await ChatHeirsTests.teammateAsync(host, "Alice", work, own);
    const chat = await OldChat.createAsync(host, new ChatInheritance(new RequestedSettings("fake", null, null, null, inherited), work.id));
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, alice.id));
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, alice.id, inChat));

    Assert.areEqual(expected, (await ChatHeirsTests.memberAfterAsync(host, chat, alice))?.mode);
  }

  @TestMethod
  @TestData("look", "free")
  @TestData(null, "free")
  @TestData("all", "gone")
  public async waitsForThePersonsChoiceWhereNoModeOfTheProviderIsWithinBoth(own: string | null, inherited: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { work, far } = await ChatHeirsTests.farAsync(host, own !== "look");
    const alice = await ChatHeirsTests.teammateAsync(host, "Alice", work, own);
    const requested = new RequestedSettings("cloud", "fake-large", null, null, inherited);
    const chat = await OldChat.createAsync(host, new ChatInheritance(requested, far.id));
    const heirs = ChatHeirsTests.heirs(host);

    const asked = await heirs.goOnAsync(chat.id);
    const again = await heirs.goOnAsync(chat.id);
    const waiting = await host.chats.findMemberAsync(new ChatMemberParams(chat.id, alice.id));
    const refused = [await heirs.chooseModeAsync(new ChatMemberModeParams(chat.id, alice.id, "gone")), await heirs.chooseModeAsync(new ChatMemberModeParams(chat.id, "other", "free")),
      await heirs.chooseAsync(chat.id, "missing")];
    const given = await heirs.chooseModeAsync(new ChatMemberModeParams(chat.id, alice.id, "free"));

    Assert.areEqual([alice.id, alice.id, far.id, "fake-large"].join(),
      [asked?.responder?.teammateId, asked?.inheritance?.heirId, asked?.inheritance?.providerId, asked?.inheritance?.requested?.model].join());
    Assert.areEqual([asked, asked, asked, asked].map(t => JSON.stringify(t?.toJson())).join(), [again, ...refused].map(t => JSON.stringify(t?.toJson())).join());
    Assert.areEqual("null null", `${waiting?.mode} ${waiting?.settings}`);
    Assert.areEqual(`${alice.id} null`, `${given?.responder?.teammateId} ${given?.inheritance}`);
    const member = await host.chats.findMemberAsync(new ChatMemberParams(chat.id, alice.id));
    Assert.areEqual(`free fake-large ${far.id}`, `${member?.mode} ${member?.settings?.model} ${member?.settings?.providerId}`);
  }

  @TestMethod
  public async asksForTheModeOfTheOneThePersonChoosesInsteadAndGoesOnOnceOneFits(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { work, far } = await ChatHeirsTests.farAsync(host);
    const alice = await ChatHeirsTests.teammateAsync(host, "Alice", work, "look");
    const bob = await ChatHeirsTests.teammateAsync(host, "Bob", work, "look");
    const cleo = await ChatHeirsTests.teammateAsync(host, "Cleo", work, "all");
    const left = new ChatInheritance(new RequestedSettings("cloud", null, null, null, "free"), far.id);
    const [moved, removed] = [await OldChat.createAsync(host, left), await OldChat.createAsync(host, left)];
    const heirs = ChatHeirsTests.heirs(host);

    const bobs = [await heirs.chooseAsync(moved.id, bob.id), await heirs.goOnAsync(moved.id)];
    const cleos = await heirs.chooseAsync(moved.id, cleo.id);
    await heirs.chooseAsync(removed.id, alice.id);
    await host.chats.removeMemberAsync(new ChatMemberParams(removed.id, alice.id));
    const next = await heirs.goOnAsync(removed.id);

    Assert.areEqual([bob.id, bob.id].join(), bobs.map(t => t?.inheritance?.heirId).join());
    Assert.areEqual(`${cleo.id} null free`,
      `${cleos?.responder?.teammateId} ${cleos?.inheritance} ${(await host.chats.findMemberAsync(new ChatMemberParams(moved.id, cleo.id)))?.mode}`);
    Assert.areEqual(`${cleo.id} null`, `${next?.responder?.teammateId} ${next?.inheritance}`);
  }

  @TestMethod
  @TestData(null, null, true)
  @TestData("look", null, false)
  @TestData("all", "all", true)
  public async goesOnWithAProviderWithoutModesOnlyWhereNothingLimitsTheTeammate(own: string | null, inherited: string | null, goesOn: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    ChatHeirsTests.giveModes(host.adapter, "ask", "look", "all");
    host.registry.register(new FakeProviderAdapter("cloud"));
    const [work, far] = [await host.createProviderAsync(), await host.createProviderAsync("cloud", "Far")];
    const alice = await ChatHeirsTests.teammateAsync(host, "Alice", Object.isNull(own) ? far : work, own);
    const chat = await OldChat.createAsync(host, new ChatInheritance(new RequestedSettings("cloud", "fake-large", null, null, inherited), far.id));
    const heirs = ChatHeirsTests.heirs(host);

    const found = await heirs.goOnAsync(chat.id);
    const members = (await host.chats.listMembersAsync(new ChatIdParams(chat.id))).length;
    const chosen = await heirs.chooseAsync(chat.id, alice.id);

    Assert.areEqual(goesOn ? `${alice.id} null 1` : `undefined ${JSON.stringify(chat.inheritance?.toJson())} 0`,
      `${found?.responder?.teammateId} ${Object.isNull(found?.inheritance ?? null) ? null : JSON.stringify(found?.inheritance?.toJson())} ${members}`);
    Assert.areEqual(`${alice.id} null ${goesOn ? "fake-large" : undefined}`,
      `${chosen?.responder?.teammateId} ${chosen?.inheritance} ${(await host.chats.findMemberAsync(new ChatMemberParams(chat.id, alice.id)))?.settings?.model}`);
  }

  @TestMethod
  public async keepsWhatTheDefaultLeftWhileTheProviderIsNotThere(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { work, far } = await ChatHeirsTests.farAsync(host);
    const alice = await ChatHeirsTests.teammateAsync(host, "Alice", work, "all");
    const requested = new RequestedSettings("cloud", "fake-large", "high", null, "check");
    const [back, chosen, account, kind] = [await OldChat.createAsync(host, new ChatInheritance(requested, far.id)), await OldChat.createAsync(host, new ChatInheritance(requested, far.id)),
      await OldChat.createAsync(host, new ChatInheritance(requested, "missing")), await OldChat.createAsync(host, new ChatInheritance(requested, work.id))];
    await host.messages.insertAsync(ChatHeirsTests.answered(back, 1, requested, far.id, "session-1"));
    const cloud = host.registry.unregister("cloud");
    const heirs = ChatHeirsTests.heirs(host);

    const kept: string[] = [];
    for (const chat of [back, chosen, account, kind])
      kept.push(String(JSON.stringify((await heirs.goOnAsync(chat.id))?.toJson()) === JSON.stringify(chat.toJson())));
    const members = (await host.chats.listMembersAsync(new ChatIdParams(back.id))).length;
    const own = await heirs.chooseAsync(chosen.id, alice.id);
    host.registry.register(cloud ?? new FakeProviderAdapter("cloud"));

    Assert.areEqual("true,true,true,true 0", `${kept.join()} ${members}`);
    Assert.areEqual(`${alice.id} null`, `${own?.responder?.teammateId} ${own?.inheritance}`);
    Assert.areEqual("null", ChatHeirsTests.describe(await host.chats.findMemberAsync(new ChatMemberParams(chosen.id, alice.id))));
    const member = await ChatHeirsTests.memberAfterAsync(host, back, alice);
    Assert.areEqual(`check fake-large high ${far.id} session-1 ${far.id}`, `${member?.mode} ${ChatHeirsTests.describe(member)}`);
  }

  @TestMethod
  public async countsTheDefaultsRepliesOfTheSessionAsRead(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const work = await host.createProviderAsync();
    const alice = await ChatHeirsTests.teammateAsync(host, "Alice", work);
    const chat = await host.createChatAsync();
    const requested = new RequestedSettings("fake", null, null);
    const sent = ChatHeirsTests.asked(chat, 4, []);
    for (const message of [ChatHeirsTests.asked(chat, 0, []), ChatHeirsTests.answered(chat, 1, requested, work.id, "session-1"), ChatHeirsTests.asked(chat, 2, []),
      ChatHeirsTests.answered(chat, 3, requested, work.id, "session-2"), sent])
      await host.messages.insertAsync(message);
    const context = new ParticipantContext(host.messages, host.teammates, host.chats);
    const reply = new Message("next", chat.id, 5, MessageAuthor.Provider, sent.id, MessageStatus.Pending, [], ChatHeirsTests.provenance(requested, work.id, null),
      ChatHeirsTests.at(5), null, null, [], alice.id, "Alice");

    const prompts = [await context.createAsync(reply, sent, "session-2"), await context.createAsync(reply, sent, "session-1"),
      await context.createAsync(reply, sent, "fork-1", new ForkedSession("fake", work.id, "fork-1", null, "session-2")),
      await context.createAsync(reply, sent, "fork-1", new ForkedSession("fake", work.id, "fork-1"))];

    Assert.areEqual("4|2,3,4|4|0,1,2,3,4", prompts.map(t => [0, 1, 2, 3, 4].filter(n => t.includes(`Text ${n}.`)).join()).join("|"), prompts.join("\n---\n"));
  }

  private static async farAsync(host: CoreHost, onlyFree: boolean = false): Promise<FarProviders> {
    ChatHeirsTests.giveModes(host.adapter, "ask", "look", "all");
    const cloud = new FakeProviderAdapter("cloud");
    cloud.modeIds = onlyFree ? ["free"] : ["free", "check"];
    cloud.unrestrictedModes = ["free"];
    cloud.asksBeforeEditsModes = ["check"];
    host.registry.register(cloud);
    return new FarProviders(await host.createProviderAsync(), await host.createProviderAsync("cloud", "Far"));
  }

  private static heirs(host: CoreHost, lines: string[] = []): ChatHeirs {
    return new ChatHeirs(host.context, host.chats, host.messages, host.providers, host.teammates, host.registry, host.log,
      (_chatId: string, line: SessionChangedLine) => Promise.resolve(() => {
        lines.push(line.toDetail("t").text);
      }));
  }

  private static teammateAsync(host: CoreHost, name: string, provider: Provider, mode: string | null = null): Promise<Teammate> {
    return host.teammates.createAsync(new TeammateCreateParams(name, "Helps.", provider.id, Harness.Provider, null, null, null, mode));
  }

  private static async memberAfterAsync(host: CoreHost, chat: Chat, teammate: Teammate, lines: string[] = []): Promise<ChatMember | null> {
    await ChatHeirsTests.heirs(host, lines).goOnAsync(chat.id);
    return host.chats.findMemberAsync(new ChatMemberParams(chat.id, teammate.id));
  }

  private static describe(member: ChatMember | null): string {
    const settings = member?.settings ?? null;
    return Object.isNull(settings) ? "null"
      : [settings.model, settings.effort, settings.providerId, member?.nativeSessionId, member?.sessionProviderId].map(String).join(" ");
  }

  private static giveModes(adapter: FakeProviderAdapter, asks: string, readOnly: string, unrestricted: string): void {
    adapter.modeIds = [asks, readOnly, unrestricted];
    adapter.asksBeforeEditsModes = [asks];
    adapter.readOnlyModes = [readOnly];
    adapter.unrestrictedModes = [unrestricted];
  }

  private static at(sequence: number): string {
    return new Date(Date.UTC(2026, 11, 1, 9, 0, sequence)).toISOString();
  }

  private static text(sequence: number): MessageDetail {
    return new MessageDetail(0, DetailKind.Text, `Text ${sequence}.`, null, ChatHeirsTests.at(sequence));
  }

  private static asked(chat: Chat, sequence: number, mentioned: readonly Teammate[], sender: MessageSender | null = null): Message {
    const time = ChatHeirsTests.at(sequence);
    return new Message(`${chat.id}-${sequence}`, chat.id, sequence, MessageAuthor.User, null, MessageStatus.Completed, [ChatHeirsTests.text(sequence)], null,
      time, null, time, [], null, null, mentioned.map(t => new TeammateMention(t.id, t.name)), sender);
  }

  private static answered(chat: Chat, sequence: number, requested: RequestedSettings, providerId: string, session: string): Message {
    const time = ChatHeirsTests.at(sequence);
    return new Message(`${chat.id}-${sequence}`, chat.id, sequence, MessageAuthor.Provider, `${chat.id}-${sequence - 1}`, MessageStatus.Completed,
      [ChatHeirsTests.text(sequence)], ChatHeirsTests.provenance(requested, providerId, session), time, time, time);
  }

  private static provenance(requested: RequestedSettings, providerId: string, session: string | null): Provenance {
    return new Provenance(providerId, requested, new ObservedSettings(null, null, null, null), session, false, session);
  }
}
