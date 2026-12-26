/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { Resources, SessionReminder, TurnReminder } from "@noldova/teamrun.core";
import {
  Approval, ApprovalDecideParams, ApprovalKind, ApprovalQuestion, ApprovalStatus, type Chat, ChatIdParams, ChatInheritance, ChatPlanFirstParams, ChatSessionResetParams, DetailKind, Harness, Message,
  MessageAuthor, MessageDelivery, MessageDetail, MessageIdParams, MessageListParams, MessageSendParams, MessageStatus, ObservedSettings, PersonFlag, type Provider, Provenance,
  QuestionAnswer, ReplyPlan, RequestedSettings, type Teammate, TeammateCreateParams, WaitingMessageAddParams
} from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { Listed } from "../../fixtures/listed.fixture.js";
import { OldChat } from "../../fixtures/old-chat.fixture.js";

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

    Assert.areEqual(Resources.formatPlanNotAwaitingApproval(`${chat.id}-1`), approved.info.message);
    Assert.areEqual(Resources.teammateRequired, reset.info.message);
    Assert.areEqual(0, host.adapter.requests.length);
  }

  private static async oldAsync(host: CoreHost, provider: Provider): Promise<Chat> {
    const chat = await host.createChatAsync();
    const requested = new RequestedSettings("fake", null, null);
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

  private static teammateAsync(host: CoreHost, name: string, provider: Provider): Promise<Teammate> {
    return host.teammates.createAsync(new TeammateCreateParams(name, null, provider.id, Harness.Provider, null, null));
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
