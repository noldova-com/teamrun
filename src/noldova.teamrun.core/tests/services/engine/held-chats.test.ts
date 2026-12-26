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
import { ReminderReport, Resources, SessionReminder, TurnReminder } from "@noldova/teamrun.core";
import {
  Approval, ApprovalDecideParams, ApprovalKind, ApprovalQuestion, ApprovalStatus, type Chat, ChatIdParams, ChatInheritance, ChatMemberModeParams, ChatMemberSettings, ChatMemberSettingsParams, ChatPlanFirstParams, ChatResponder, ChatResponderParams, ChatRewindParams, ChatSessionResetParams, DetailKind, Harness, Message,
  MessageAuthor, MessageDelivery, MessageDetail, MessageIdParams, MessageListParams, MessageSendParams, MessageStatus, ObservedSettings, PersonFlag, type Provider, Provenance,
  QuestionAnswer, ReplyPlan, RequestedSettings, SenderEnvironment, type Teammate, TeammateCreateParams, WaitingMessageAddParams
} from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { FakeProviderAdapter } from "../../fixtures/fake-provider-adapter.fixture.js";
import { Listed } from "../../fixtures/listed.fixture.js";
import { OldChat } from "../../fixtures/old-chat.fixture.js";

class AskedChat {
  public readonly chat: Chat;
  public readonly alice: Teammate;
  public readonly work: Provider;
  public readonly cloud: FakeProviderAdapter;

  public constructor(chat: Chat, alice: Teammate, work: Provider, cloud: FakeProviderAdapter) {
    this.chat = chat;
    this.alice = alice;
    this.work = work;
    this.cloud = cloud;
  }
}

@TestClass
export class HeldChatsTests {
  @TestMethod
  public async holdsAWaitingMessageAWakeAndAnAnswerUntilThereIsATeammateWhoThenGetsEach(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const work = await host.createProviderAsync();
    const [written, woken, asked] = [await HeldChatsTests.oldAsync(host, work), await HeldChatsTests.oldAsync(host, work), await HeldChatsTests.oldAsync(host, work)];
    const question = new Approval("a1", `${asked.id}-1`, ApprovalKind.Question, "question", "Which one?", { replyTo: "msg-1" }, Resources.questionOptions, ApprovalStatus.Pending, null,
      HeldChatsTests.at(1), null, [new ApprovalQuestion("0", String.empty, "Which one?", [], false, true, false)]);
    await host.approvals.insertAsync(question);
    const wake = { id: "w1", kind: "Reply", chatId: woken.id, sourceMessageId: `${woken.id}-1`, watchedChatId: written.id, watchedIds: ["gone"], state: "Ready",
      text: "The work ended.", hop: 1, createdAt: "t", turns: 1, quiet: false };
    await host.context.database.connection.executeAsync(new SqlQuery("INSERT INTO chatWakes (id, chatId, state, json, updatedAt) VALUES (?, ?, 'Ready', ?, 't')",
      [wake.id, woken.id, JSON.stringify(wake)]));

    await host.engine.reconcileAsync();
    await host.engine.addWaitingAsync(new WaitingMessageAddParams(new MessageSendParams(written.id, "Go on", null, null), MessageDelivery.Queue));
    await host.engine.decideAsync(new ApprovalDecideParams(question.id, Resources.answerOptionId, [new QuestionAnswer("0", [], "The first")]));
    await host.engine.waitForIdle();
    const held = [host.adapter.requests.length, (await host.engine.listWaitingAsync(new ChatIdParams(written.id))).messages.length,
      (await host.approvals.listUnsentAnswersAsync()).length, await HeldChatsTests.wakeStateAsync(host)].join();
    const chats = [written, woken, asked];
    const before = (await Promise.all(chats.map(t => HeldChatsTests.listAsync(host, t)))).map(t => t.length).join();

    const alice = await HeldChatsTests.teammateAsync(host, "Alice", work);
    await host.engine.releaseHeldAsync();
    await host.adapter.requested(3);
    await host.engine.waitForIdle();

    const after = await Promise.all(chats.map(t => HeldChatsTests.listAsync(host, t)));
    Assert.areEqual("0,1,1,Ready|2,2,2", `${held}|${before}`);
    Assert.areEqual("4,4,4", after.map(t => t.length).join());
    Assert.areEqual([alice.id, alice.id, alice.id].join(), after.map(t => Listed.at(t, 3).teammateId).join());
    Assert.areEqual("Go on,The work ended.,true", [Listed.at(Listed.at(after, 0), 2).details[0]?.text, Listed.at(Listed.at(after, 1), 2).details[0]?.text,
      Listed.at(Listed.at(after, 2), 2).details[0]?.text.endsWith("The first")].join());
    Assert.areEqual("0,0,Delivered", [(await host.engine.listWaitingAsync(new ChatIdParams(written.id))).messages.length,
      (await host.approvals.listUnsentAnswersAsync()).length, await HeldChatsTests.wakeStateAsync(host)].join());
    Assert.areEqual(3, host.adapter.requests.length);
  }

  @TestMethod
  public async startsNothingInAnOldChatWhereNothingWaitsWhenATeammateIsMade(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const work = await host.createProviderAsync();
    const chat = await HeldChatsTests.oldAsync(host, work);

    await HeldChatsTests.teammateAsync(host, "Alice", work);
    await host.engine.releaseHeldAsync();
    await host.engine.waitForIdle();

    Assert.areEqual(0, host.adapter.requests.length);
    Assert.isNotNull((await host.chats.findAsync(chat.id))?.inheritance ?? null);
  }

  @TestMethod
  public async keepsAFlagAndAReminderInAnOldChatAndGivesThemToTheTeammateWhoGoesOn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const work = await host.createProviderAsync();
    const chat = await HeldChatsTests.oldAsync(host, work);
    const connection = host.context.database.connection;
    const flag = new PersonFlag("f1", chat.id, null, `${chat.id}-1`, 1, "Which one?", HeldChatsTests.at(1));
    await connection.executeAsync(new SqlQuery(Resources.insertPersonFlag, [flag.id, chat.id, flag.messageId, JSON.stringify(flag.toJson())]));
    const now = host.timer.now();
    const due = now + 2 * Resources.reminderCheckInterval;
    const reminder = new SessionReminder("r1", chat.id, null, "fake", "session-1", flag.messageId, flag.messageId, 0, 1, now, now,
      new TurnReminder("c0ffee01", "0 9 * * *", false, "Look again", true, due));
    await connection.executeAsync(new SqlQuery(Resources.insertSessionReminder, [reminder.id, chat.id, null, JSON.stringify(reminder.toJson()), HeldChatsTests.at(1)]));

    await host.engine.reconcileAsync();
    await HeldChatsTests.passAsync(host, due - now);
    const held = [host.adapter.requests.length, await HeldChatsTests.ownersAsync(host)].join();
    const alice = await HeldChatsTests.teammateAsync(host, "Alice", work);
    const taken = await host.engine.goOnAsync(chat.id);

    Assert.areEqual("0,none none", held);
    Assert.areEqual(alice.id, taken.responder?.teammateId);
    Assert.areEqual(`${alice.id} ${alice.id}`, await HeldChatsTests.ownersAsync(host));
  }

  @TestMethod
  public async letsTheTeammateWhoGoesOnFollowAPlanOfTheDefault(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["ask", "plan"];
    host.adapter.readOnlyModes = ["plan"];
    host.adapter.planMode = "plan";
    const work = await host.createProviderAsync();
    const chat = await host.createChatAsync();
    const planned = await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    const requested = new RequestedSettings("fake", null, null, null, "ask", true);
    await HeldChatsTests.fillAsync(host, planned, work, requested, new MessageDetail(1, DetailKind.Plan, "Tidy", new ReplyPlan([], null, "# Tidy").toJson(), HeldChatsTests.at(1)));
    await OldChat.leaveAsync(host, planned, new ChatInheritance(requested, work.id));
    const alice = await HeldChatsTests.teammateAsync(host, "Alice", work);

    await host.engine.approvePlanAsync(new MessageIdParams(`${chat.id}-1`));
    await host.engine.waitForIdle();

    const messages = await HeldChatsTests.listAsync(host, chat);
    Assert.areEqual("true", String(ReplyPlan.ofDetails(Listed.at(messages, 1).details)?.approved));
    Assert.areEqual(alice.id, Listed.at(messages, 3).teammateId);
    Assert.areEqual("ask false", [Listed.at(host.adapter.requests, 0).requested.mode, Listed.at(host.adapter.requests, 0).requested.planFirst].join(" "));
  }

  @TestMethod
  public async approvesNoPlanAndResetsNoSessionWhileNoTeammateCanGoOn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["ask", "plan"];
    host.adapter.planMode = "plan";
    const work = await host.createProviderAsync();
    const chat = await host.createChatAsync();
    const planned = await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    const requested = new RequestedSettings("fake", null, null, null, "ask", true);
    await HeldChatsTests.fillAsync(host, planned, work, requested, new MessageDetail(1, DetailKind.Plan, "Tidy", new ReplyPlan([], null, "# Tidy").toJson(), HeldChatsTests.at(1)));
    await OldChat.leaveAsync(host, planned, new ChatInheritance(requested, work.id));

    const approved = await Assert.throwsAsync(() => host.engine.approvePlanAsync(new MessageIdParams(`${chat.id}-1`)), ServiceException);
    const reset = await Assert.throwsAsync(() => host.engine.resetSessionAsync(new ChatSessionResetParams(chat.id, null)), ServiceException);
    const fresh = await host.createChatAsync();
    const unanswered = await Assert.throwsAsync(() => host.engine.resetSessionAsync(new ChatSessionResetParams(fresh.id, null)), ServiceException);

    Assert.areEqual(Resources.formatPlanNotAwaitingApproval(`${chat.id}-1`), approved.info.message);
    Assert.areEqual(Resources.teammateRequired, reset.info.message);
    Assert.areEqual(Resources.teammateRequired, unanswered.info.message);
    Assert.areEqual(0, host.adapter.requests.length);
  }

  @TestMethod
  @TestData(null, "all", "ask")
  @TestData("look", "all", "look")
  @TestData("all", "gone", "look")
  public async startsTheTurnOfAnOldChatInTheHighestModeWithinTheChatsAndTheTeammates(own: string | null, inherited: string, expected: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    HeldChatsTests.giveModes(host.adapter);
    const work = await host.createProviderAsync();
    const chat = await HeldChatsTests.oldAsync(host, work, new RequestedSettings("fake", null, null, null, inherited));
    await HeldChatsTests.teammateAsync(host, "Alice", work, own);

    await host.engine.sendAsync(new MessageSendParams(chat.id, "Go on", null, null));
    await host.engine.waitForIdle();
    await host.engine.sendAsync(new MessageSendParams(chat.id, "And again", null, null));
    await host.engine.waitForIdle();

    Assert.areEqual(`${expected},${expected}`, host.adapter.requests.map(t => t.requested.mode).join());
  }

  @TestMethod
  public async startsNoTurnOfATeammateBeforeThePersonHasChosenItsModeAndThenSendsWhatWaited(): Promise<void> {
    await using host = await CoreHost.createAsync();
    HeldChatsTests.giveModes(host.adapter);
    const cloud = new FakeProviderAdapter("cloud");
    cloud.modeIds = ["free"];
    cloud.unrestrictedModes = ["free"];
    host.registry.register(cloud);
    const [work, far] = [await host.createProviderAsync(), await host.createProviderAsync("cloud", "Far")];
    const chat = await HeldChatsTests.oldAsync(host, far, new RequestedSettings("cloud", null, null, null, "free"));
    await host.engine.addWaitingAsync(new WaitingMessageAddParams(new MessageSendParams(chat.id, "Go on", null, null), MessageDelivery.Queue));
    const alice = await HeldChatsTests.teammateAsync(host, "Alice", work, "look");
    await host.engine.releaseHeldAsync();
    await host.engine.waitForIdle();

    const settings = new ChatMemberSettings(null, "high", null);
    const refused = [() => host.engine.sendAsync(new MessageSendParams(chat.id, "Hi", null, null)), () => host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice Hi", null, null, [], [alice.id])),
      () => host.engine.resetSessionAsync(new ChatSessionResetParams(chat.id, null)), () => host.engine.rewindAsync(new ChatRewindParams(chat.id, `${chat.id}-0`, false)),
      () => host.engine.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, alice.id, settings)), () => host.engine.setMemberModeAsync(new ChatMemberModeParams(chat.id, alice.id, null))];
    const said: string[] = [];
    for (const send of refused)
      said.push((await Assert.throwsAsync(send, ServiceException)).info.message);
    const before = [host.adapter.requests.length, cloud.requests.length, (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.length].join();
    const member = await host.engine.setMemberModeAsync(new ChatMemberModeParams(chat.id, alice.id, "free"));
    await cloud.requested(1);
    await host.engine.waitForIdle();

    Assert.areEqual(refused.map(() => Resources.formatModeRequired("Alice")).join("|"), said.join("|"));
    Assert.areEqual("0,0,1", before);
    Assert.areEqual("free free", `${member.mode} ${cloud.requests.map(t => t.requested.mode).join()}`);
    Assert.isNull((await host.chats.findAsync(chat.id))?.inheritance ?? null);
  }

  @TestMethod
  public async refusesEverySendToAChatThatWaitsForThePersonWithALineThatSaysWhy(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const asked = await HeldChatsTests.askedAsync(host);
    const bob = await HeldChatsTests.teammateAsync(host, "Bob", asked.work, "all");
    const own = await host.createChatAsync();
    const nobodys = await HeldChatsTests.oldAsync(host, asked.work, new RequestedSettings("gone", null, null));
    const said: string[] = [];
    const refuseAsync = async (params: MessageSendParams, commandLine: boolean): Promise<void> => {
      said.push((await Assert.throwsAsync(() => host.engine.sendOrQueueAsync(params, undefined, commandLine), ServiceException)).info.message);
    };
    host.adapter.holdTurn = async request => {
      const token = SenderEnvironment.read(request.environment);
      await refuseAsync(new MessageSendParams(asked.chat.id, "Look", null, null, [], [], null, token), false);
      await refuseAsync(new MessageSendParams(asked.chat.id, "@Alice look", null, null, [], [asked.alice.id], null, token), false);
      await refuseAsync(new MessageSendParams(nobodys.id, "Look", null, null, [], [], null, token), false);
    };

    await host.engine.sendAsync(new MessageSendParams(own.id, "@Bob start", null, null, [], [bob.id]));
    await host.engine.waitForIdle();
    await refuseAsync(new MessageSendParams(asked.chat.id, "Look", null, null), true);
    await refuseAsync(new MessageSendParams(nobodys.id, "Look", null, null), true);

    const mode = Resources.formatModeRequired("Alice");
    Assert.areEqual([mode, mode, Resources.teammateRequired, mode, Resources.teammateRequired].join("|"), said.join("|"));
    Assert.areEqual("2,2", [(await HeldChatsTests.listAsync(host, asked.chat)).length, (await HeldChatsTests.listAsync(host, nobodys)).length].join());
    Assert.areEqual("1,0", [host.adapter.requests.length, asked.cloud.requests.length].join());
  }

  @TestMethod
  public async startsNobodyByAHandOffWhileTheModeIsNotChosenAndLetsWhatIsQueuedWaitForIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { work, cloud, chat, alice } = await HeldChatsTests.askedAsync(host);
    const bob = await HeldChatsTests.teammateAsync(host, "Bob", work, "all");
    await HeldChatsTests.teammateAsync(host, "Carl", work, "all");
    host.adapter.turnTexts = [["@Alice: go on\n\n@Carl: go on"], ["Done."]];
    host.adapter.holdTurn = async () => {
      if (host.adapter.requests.length === 1)
        await host.engine.addWaitingAsync(new WaitingMessageAddParams(new MessageSendParams(chat.id, "And then this", null, null), MessageDelivery.Queue));
    };

    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob start", null, null, [], [bob.id]));
    await host.engine.waitForIdle();
    const reply = Listed.at(await HeldChatsTests.listAsync(host, chat), 3);
    const waiting = (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.map(t => String(t.failure)).join();
    const before = [host.adapter.requests.length, cloud.requests.length].join();
    await host.engine.setMemberModeAsync(new ChatMemberModeParams(chat.id, alice.id, "free"));
    await cloud.requested(1);
    await host.engine.waitForIdle();

    Assert.areEqual(`${bob.id} Alice didn't start: its provider ${Resources.modeNotChosen}.`, `${reply.teammateId} ${reply.details.at(-1)?.text}`);
    Assert.areEqual("null 2,0", `${waiting} ${before}`);
    Assert.isTrue(Listed.at(cloud.requests, 0).prompt.endsWith("And then this"), Listed.at(cloud.requests, 0).prompt);
    Assert.areEqual("free", Listed.at(cloud.requests, 0).requested.mode);
    Assert.areEqual(0, (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.length);
  }

  @TestMethod
  public async keepsAReminderOfAChatThatWaitsForThePersonAndGivesItToTheTeammateWithTheChosenMode(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { cloud, chat, alice } = await HeldChatsTests.askedAsync(host);
    const now = host.timer.now();
    const due = now + 2 * Resources.reminderCheckInterval;
    const reminder = new SessionReminder("r1", chat.id, null, "cloud", "session-1", `${chat.id}-1`, `${chat.id}-1`, 0, 1, now, now,
      new TurnReminder("c0ffee01", "0 9 * * *", false, "Look again", true, due));
    await host.context.database.connection.executeAsync(new SqlQuery(Resources.insertSessionReminder,
      [reminder.id, chat.id, null, JSON.stringify(reminder.toJson()), HeldChatsTests.at(1)]));

    await host.engine.reconcileAsync();
    await HeldChatsTests.passAsync(host, due - now);
    const held = [host.adapter.requests.length, cloud.requests.length, await HeldChatsTests.ownersAsync(host)].join();
    await host.engine.setMemberModeAsync(new ChatMemberModeParams(chat.id, alice.id, "free"));

    Assert.areEqual("0,0,none", held);
    Assert.areEqual(alice.id, await HeldChatsTests.ownersAsync(host));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async keepsAMembersOwnReminderAsItIsInAChatThatWaitsForThePersonAndStartsItOnceAfterTheChoice(repeats: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { work, chat, alice } = await HeldChatsTests.askedAsync(host);
    const bob = await HeldChatsTests.teammateAsync(host, "Bob", work, "all");
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob set a reminder", null, null, [], [bob.id]));
    await host.engine.waitForIdle();
    const session = (await host.messages.findAsync(Listed.at(sent.replies, 0).id))?.provenance?.nativeSessionId;
    const now = host.timer.now();
    const due = now + 2 * Resources.reminderLead;
    let opened = 0;
    host.adapter.openSessionAsync = () => {
      opened++;
      return Promise.resolve();
    };
    await host.adapter.lastListener?.onRemindersAsync?.(new ReminderReport(String(session), 0, now,
      [new TurnReminder("c0ffee01", "0 9 * * *", repeats, "Look again", true, due),
      new TurnReminder("later", "0 7 * * *", false, "Much later", true, now + 100 * Resources.reminderLead)]));
    const kept = await HeldChatsTests.remindersAsync(host);

    await HeldChatsTests.passAsync(host, Resources.reminderLead + Resources.reminderCheckInterval);
    const early = [await HeldChatsTests.remindersAsync(host) === kept, opened, host.adapter.requests.length].join();
    await HeldChatsTests.passAsync(host, 2 * Resources.reminderLead);
    const late = [await HeldChatsTests.remindersAsync(host) === kept, opened, host.adapter.requests.length].join();
    await host.engine.setMemberModeAsync(new ChatMemberModeParams(chat.id, alice.id, "free"));
    await HeldChatsTests.passAsync(host, Resources.reminderCheckInterval);
    await host.adapter.requested(2);
    await host.engine.waitForIdle();
    await HeldChatsTests.passAsync(host, Resources.reminderCheckInterval);
    await host.engine.waitForIdle();

    Assert.isTrue(kept.includes(bob.id), kept);
    Assert.areEqual("true,0,1|true,0,1", `${early}|${late}`);
    Assert.areEqual(2, host.adapter.requests.length);
    Assert.isTrue(Listed.at(host.adapter.requests, 1).prompt.includes("Look again"), Listed.at(host.adapter.requests, 1).prompt);
    await host.engine.shutdown();
  }

  @TestMethod
  public async holdsAnOldChatWhoseProviderIsNotThereUntilItIsBackOrThePersonChoosesSomebody(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const cloud = new FakeProviderAdapter("cloud");
    HeldChatsTests.giveModes(host.adapter);
    HeldChatsTests.giveModes(cloud);
    host.registry.register(cloud);
    const [work, far] = [await host.createProviderAsync(), await host.createProviderAsync("cloud", "Far")];
    const [back, chosen] = [await HeldChatsTests.oldAsync(host, far, new RequestedSettings("cloud", null, null)), await HeldChatsTests.oldAsync(host, far, new RequestedSettings("cloud", null, null))];
    host.registry.unregister("cloud");
    for (const chat of [back, chosen])
      await host.engine.addWaitingAsync(new WaitingMessageAddParams(new MessageSendParams(chat.id, "Go on", null, null), MessageDelivery.Queue));
    const alice = await HeldChatsTests.teammateAsync(host, "Alice", work);
    await host.engine.releaseHeldAsync();
    await host.engine.waitForIdle();

    const opened = await host.engine.goOnAsync(back.id);
    const read = (await HeldChatsTests.listAsync(host, back)).length;
    const refused = await Assert.throwsAsync(() => host.engine.sendAsync(new MessageSendParams(back.id, "Hi", null, null)), ServiceException);
    const before = [host.adapter.requests.length, cloud.requests.length].join();
    await host.engine.setResponderAsync(new ChatResponderParams(chosen.id, new ChatResponder(alice.id), true));
    await host.adapter.requested(1);
    await host.engine.waitForIdle();
    host.registry.register(cloud);
    await host.engine.releaseHeldAsync();
    await cloud.requested(1);
    await host.engine.waitForIdle();

    Assert.areEqual(`null 2 0,0 ${Resources.teammateRequired}`, `${opened.responder} ${read} ${before} ${refused.info.message}`);
    Assert.areEqual("null,session-1", [Listed.at(host.adapter.requests, 0).resumeNativeSessionId, Listed.at(cloud.requests, 0).resumeNativeSessionId].map(String).join());
    Assert.areEqual("1,1", [host.adapter.requests.length, cloud.requests.length].join());
  }

  @TestMethod
  public async addsATeammateNamedInTheMessageToAChatWithoutMembersWhereNoneCanBeChosen(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const alice = await HeldChatsTests.teammateAsync(host, "Alice", await host.createProviderAsync());
    const chat = await host.createChatAsync();

    const chosen = await Assert.throwsAsync(() => host.engine.sendAsync(new MessageSendParams(chat.id, "Hi", null, null, [], [], alice.id)), ServiceException);
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice Hi", null, null, [], [alice.id]));
    await host.engine.waitForIdle();

    Assert.areEqual(Resources.formatMemberNotFound(chat.title), chosen.info.message);
    Assert.areEqual(alice.id, (await host.chats.listMembersAsync(new ChatIdParams(chat.id))).map(t => t.teammateId).join());
    Assert.areEqual(1, host.adapter.requests.length);
  }

  private static async askedAsync(host: CoreHost): Promise<AskedChat> {
    HeldChatsTests.giveModes(host.adapter);
    const cloud = new FakeProviderAdapter("cloud");
    cloud.modeIds = ["free"];
    cloud.unrestrictedModes = ["free"];
    host.registry.register(cloud);
    const [work, far] = [await host.createProviderAsync(), await host.createProviderAsync("cloud", "Far")];
    const chat = await HeldChatsTests.oldAsync(host, far, new RequestedSettings("cloud", null, null, null, "free"));
    const alice = await HeldChatsTests.teammateAsync(host, "Alice", work, "look");
    await host.engine.goOnAsync(chat.id);
    return new AskedChat(chat, alice, work, cloud);
  }

  private static giveModes(adapter: FakeProviderAdapter): void {
    adapter.modeIds = ["ask", "look", "all"];
    adapter.asksBeforeEditsModes = ["ask"];
    adapter.readOnlyModes = ["look"];
    adapter.unrestrictedModes = ["all"];
  }

  private static async oldAsync(host: CoreHost, provider: Provider, requested: RequestedSettings = new RequestedSettings("fake", null, null)): Promise<Chat> {
    const chat = await host.createChatAsync();
    await HeldChatsTests.fillAsync(host, chat, provider, requested, null);
    await OldChat.leaveAsync(host, chat, new ChatInheritance(requested, provider.id));
    return chat;
  }

  private static async fillAsync(host: CoreHost, chat: Chat, provider: Provider, requested: RequestedSettings, plan: MessageDetail | null): Promise<void> {
    const [first, second] = [HeldChatsTests.at(0), HeldChatsTests.at(1)];
    const answer = new MessageDetail(0, DetailKind.Text, "Hello.", null, second);
    await host.messages.insertAsync(new Message(`${chat.id}-0`, chat.id, 0, MessageAuthor.User, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Text, "Hi", null, first)], null, first, null, first));
    await host.messages.insertAsync(new Message(`${chat.id}-1`, chat.id, 1, MessageAuthor.Provider, `${chat.id}-0`, MessageStatus.Completed,
      Object.isNull(plan) ? [answer] : [answer, plan], new Provenance(provider.id, requested, new ObservedSettings(null, null, null, null), "session-1", false),
      second, second, second));
  }

  private static teammateAsync(host: CoreHost, name: string, provider: Provider, mode: string | null = null): Promise<Teammate> {
    return host.teammates.createAsync(new TeammateCreateParams(name, null, provider.id, Harness.Provider, null, null, null, mode));
  }

  private static listAsync(host: CoreHost, chat: Chat): Promise<readonly Message[]> {
    return host.messages.listAsync(new MessageListParams(chat.id, null));
  }

  private static async wakeStateAsync(host: CoreHost): Promise<string> {
    const rows = await host.context.database.connection.queryAsync(new SqlQuery("SELECT state FROM chatWakes"));
    return rows.map(t => t.readString("state")).join();
  }

  private static async ownersAsync(host: CoreHost): Promise<string> {
    const rows = await host.context.database.connection.queryAsync(new SqlQuery("SELECT coalesce(json ->> '$.teammateId', 'none') AS id FROM personFlags "
      + "UNION ALL SELECT coalesce(json ->> '$.teammateId', 'none') AS id FROM sessionReminders"));
    return rows.map(t => t.readString("id")).join(" ");
  }

  private static async remindersAsync(host: CoreHost): Promise<string> {
    return (await host.context.database.connection.queryAsync(new SqlQuery("SELECT json FROM sessionReminders"))).map(t => t.readString("json")).join();
  }

  private static async passAsync(host: CoreHost, time: number): Promise<void> {
    await HeldChatsTests.waitsAsync(host);
    host.timer.advance(time);
    await HeldChatsTests.waitsAsync(host);
  }

  private static async waitsAsync(host: CoreHost): Promise<void> {
    const interval = Resources.reminderCheckInterval;
    while (host.timer.pendingWithin(interval) === host.timer.pendingWithin(interval - 1))
      await host.timer.delayed;
  }

  private static at(second: number): string {
    return new Date(Date.UTC(2026, 11, 1, 9, 0, second)).toISOString();
  }
}
