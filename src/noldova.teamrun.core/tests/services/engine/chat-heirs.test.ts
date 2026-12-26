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
import { ChatHeirs, ParticipantContext, Resources, UsedTeammates } from "@noldova/teamrun.core";
import {
  type Chat, ChatCreateParams, ChatIdParams, ChatInheritance, type ChatMember, ChatMemberModeParams, ChatMemberParams, ChatResponder, ChatResponderParams, DetailKind, ForkedSession, Harness, Message, MessageAuthor, MessageDetail,
  MessageListParams, MessageSender, MessageSendParams, MessageStatus, ObservedSettings, type Provider, Provenance, RequestedSettings, type Teammate, TeammateCreateParams, TeammateIdParams, TeammateMention
} from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { FakeProviderAdapter } from "../../fixtures/fake-provider-adapter.fixture.js";
import { OldChat } from "../../fixtures/old-chat.fixture.js";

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
  public async givesTheChatsProviderSettingsAndSessionToTheHeirInThisChatOnly(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare] = [await host.createProviderAsync("fake", "Work"), await host.createProviderAsync("fake", "Spare")];
    const alice = await ChatHeirsTests.teammateAsync(host, "Alice", work);
    const requested = new RequestedSettings("fake", "fake-large", "high");
    const there = await OldChat.createAsync(host, new ChatInheritance(requested, spare.id));
    const own = await OldChat.createAsync(host, new ChatInheritance(requested, work.id));
    const unchosen = await OldChat.createAsync(host, new ChatInheritance(null, null));
    const gone = await OldChat.createAsync(host, new ChatInheritance(requested, "missing"));
    await host.messages.insertAsync(ChatHeirsTests.answered(there, 1, requested, spare.id, "session-1"));
    await host.messages.insertAsync(ChatHeirsTests.answered(unchosen, 1, requested, spare.id, "session-2"));

    const members: string[] = [];
    for (const chat of [there, own, unchosen, gone])
      members.push(ChatHeirsTests.describe(await ChatHeirsTests.memberAfterAsync(host, chat, alice)));

    Assert.areEqual([`fake-large high ${spare.id} session-1 ${spare.id}`, "fake-large high null null null", `fake-large high ${spare.id} session-2 ${spare.id}`,
      "null"].join("|"), members.join("|"));
    Assert.areEqual(work.id, (await host.teammates.findAsync(alice.id))?.providerId);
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
  @TestData(null, null, "all", "all")
  @TestData(null, null, null, "ask")
  @TestData("look", null, "all", "look")
  @TestData("all", null, "ask", "ask")
  @TestData("all", "look", "all", "look")
  @TestData("look", "all", "all", "all")
  @TestData("look", null, "gone", "gone")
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
  public async takesTheModeThatAllowsTheLeastWhereNoneIsAsNarrow(): Promise<void> {
    await using host = await CoreHost.createAsync();
    ChatHeirsTests.giveModes(host.adapter, "ask", "look", "all");
    const cloud = new FakeProviderAdapter("cloud");
    cloud.modeIds = ["free", "check"];
    cloud.unrestrictedModes = ["free"];
    cloud.asksBeforeEditsModes = ["check"];
    host.registry.register(cloud);
    const [work, far] = [await host.createProviderAsync(), await host.createProviderAsync("cloud", "Far")];
    const alice = await ChatHeirsTests.teammateAsync(host, "Alice", work, "look");
    const chat = await OldChat.createAsync(host, new ChatInheritance(new RequestedSettings("cloud", null, null, null, "free"), far.id));

    Assert.areEqual("check", (await ChatHeirsTests.memberAfterAsync(host, chat, alice))?.mode);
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

  private static heirs(host: CoreHost): ChatHeirs {
    return new ChatHeirs(host.context, host.chats, host.messages, host.providers, host.teammates, host.registry);
  }

  private static teammateAsync(host: CoreHost, name: string, provider: Provider, mode: string | null = null): Promise<Teammate> {
    return host.teammates.createAsync(new TeammateCreateParams(name, "Helps.", provider.id, Harness.Provider, null, null, null, mode));
  }

  private static async memberAfterAsync(host: CoreHost, chat: Chat, teammate: Teammate): Promise<ChatMember | null> {
    await ChatHeirsTests.heirs(host).goOnAsync(chat.id);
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
