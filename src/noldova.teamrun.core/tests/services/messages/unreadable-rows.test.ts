/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";

import "@noldova/context.core";
import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { ApprovalDecideParams, ApprovalQuestion, ApprovalStatus, ChatCreateParams, ChatIdParams, ChatMemberParams, ChatRewindParams, ChatSearchParams, DetailKind, ErrorCode,
  Message, MessageAuthor, MessageDetail, MessageDetailsPageParams, MessageListParams, MessagePageParams, MessageSendParams, MessageStatus, QuestionAnswer, QuestionOption, RequestedSettings,
  Resources as ProtocolResources } from "@noldova/teamrun.protocol";
import { ChatEngine, QuestionAsk, Resources } from "@noldova/teamrun.core";
import { ServiceException } from "@noldova/teamrun.services";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { OpenReply } from "../../fixtures/open-reply.fixture.js";
import { ReplyReads } from "../../fixtures/reply-reads.fixture.js";

@TestClass
export class UnreadableRowsTests {
  private static readonly cut: string = "substr(json, 1, length(json) - 5)";
  private static readonly note: string = "TeamRun can't read this message. It kept the message's saved data.";

  @TestMethod
  @TestData("substr(json, 1, length(json) - 5)", true)
  @TestData("'{\"kind\":\"SubAgent\",\"status\":\"Running\"'", true)
  @TestData("json_set(json, '$.details[0]', 'a plain step')", false)
  @TestData("json_set(json, '$.details[0]', 5, '$.details[2]', json('[1]'))", false)
  public async stopsTheSubAgentsLeftRunningAtTheStartWhateverIsWrongWithAMessage(change: string, isKept: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reply = await OpenReply.createAsync(host);
    await host.messages.updateAsync(reply.withStatus(MessageStatus.Completed, "t2"));
    await host.messages.insertAsync(new Message("other", reply.chatId, 2, MessageAuthor.Provider, null, MessageStatus.Completed, reply.details, reply.provenance, "t", "t", "t2"));
    await UnreadableRowsTests.changeAsync(host, change, OpenReply.ID);
    const before = await OpenReply.readStoredAsync(host.context);

    await host.engine.reconcileAsync();

    const running = "\"status\":\"Running\"";
    const after = await OpenReply.readStoredAsync(host.context);
    Assert.isFalse((await OpenReply.readStoredAsync(host.context, "other")).includes(running));
    Assert.areEqual(isKept, after === before);
    Assert.areEqual(isKept, after.includes(running));
    Assert.areEqual("reply-1,other", (await host.messages.listAsync(new MessageListParams(reply.chatId, null))).map(t => t.id).join());
  }

  @TestMethod
  public async startsWithAnUnsentAnswerWhoseMessageItCannotRead(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.questionPosts = [UnreadableRowsTests.posted()];
    host.adapter.holdUntilAbort = true;
    const chat = await host.createChatAsync();
    await host.engine.sendAsync(await UnreadableRowsTests.paramsAsync(host, chat.id, "Ask me"));
    await host.until("the question", async () => (await host.approvals.listAsync(new ChatIdParams(chat.id))).length === 1);
    const [approval] = await host.approvals.listAsync(new ChatIdParams(chat.id));
    Assert.isDefined(approval);
    await host.engine.decideAsync(new ApprovalDecideParams(approval.id, Resources.answerOptionId, [new QuestionAnswer("0", ["Web"], null)]));
    host.adapter.questionPosts = [];
    host.adapter.holdUntilAbort = false;
    await host.engine.shutdown();
    await UnreadableRowsTests.changeAsync(host, "'{'", approval.messageId);
    const unsent = await host.approvals.listUnsentAnswersAsync();
    const engine = new ChatEngine(host.context, host.projects, host.chats, host.messages, host.approvals, host.providers, host.teammates, host.registry, host.events);

    await engine.reconcileAsync();
    await engine.sendAsync(await UnreadableRowsTests.paramsAsync(host, chat.id, "Again"));
    await engine.waitForIdle();

    const listed = await host.messages.listAsync(new MessageListParams(chat.id, null));
    Assert.areEqual(1, unsent.length);
    Assert.areEqual(ApprovalStatus.Approved, (await host.approvals.findAsync(approval.id))?.status);
    Assert.areEqual(MessageStatus.Completed, listed.at(-1)?.status);
    Assert.isTrue(listed.some(t => t.id === approval.messageId && t.details[0]?.text === UnreadableRowsTests.note));
    Assert.isTrue(host.log.lines.some(t => t.startsWith(`The saved message or approval ${approval.messageId} couldn't be read whole`)));
  }

  @TestMethod
  @TestData(0)
  @TestData(1)
  public async answersAndRewindsAChatWithAReplyWhoseJsonIsBroken(broken: number): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    Assert.isNotNull(chat.folder);
    const sent: string[] = [];
    for (const name of ["first", "second", "third"]) {
      host.adapter.writeFiles = { "notes.md": `${name}\n` };
      const result = await host.engine.sendAsync(await UnreadableRowsTests.paramsAsync(host, chat.id, name));
      await host.engine.waitForIdle();
      sent.push(result.sent.id, result.replies[0]?.id ?? "");
      if (sent.length === 2 * (broken + 1))
        await UnreadableRowsTests.changeAsync(host, UnreadableRowsTests.cut, sent[2 * broken + 1] ?? "");
    }
    const answered = (await host.messages.listAsync(new MessageListParams(chat.id, null))).map(t => t.details[0]?.text === UnreadableRowsTests.note ? "broken" : t.status);
    const params = new ChatRewindParams(chat.id, sent[2] ?? "", true);

    const scope = await host.engine.rewindScopeAsync(params);
    const result = await host.engine.rewindAsync(params);
    const restored = readFileSync(join(chat.folder, "notes.md"), "utf8");
    await host.engine.sendAsync(await UnreadableRowsTests.paramsAsync(host, chat.id, "again"));
    await host.engine.waitForIdle();

    Assert.areEqual([0, 1, 2, 3, 4, 5].map(t => t === 2 * broken + 1 ? "broken" : MessageStatus.Completed).join(), answered.join());
    Assert.areEqual(broken === 1, scope.wholeFolderReason === Resources.wholeFolderPartialEvidenceReason);
    Assert.areEqual(sent.slice(2).join(), result.removedMessageIds.join());
    Assert.areEqual("null", String(result.restoreRefusal));
    Assert.areEqual("first\n", restored);
    Assert.areEqual(4, (await host.messages.listAsync(new MessageListParams(chat.id, null))).length);
  }

  @TestMethod
  @TestData("substr(json, 1, length(json) - 5)")
  @TestData("'[]'")
  @TestData("'\"reply\"'")
  @TestData("json_set(json, '$.teammateId', json('[]'), '$.provenance.providerId', json('[]'))")
  @TestData("json_set(json, '$.teammateId', 5, '$.provenance', json('[]'))")
  @TestData("json_set(json, '$.teammateId', json('{}'), '$.provenance', 'provider')")
  public async keepsAMemberAndAProvidersSessionsWhileAnOpenReplyCannotBeReadAndResetsTheMemberOnARewind(damage: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reply = await OpenReply.createAsync(host);
    const member = new ChatMemberParams(reply.chatId, reply.teammateId ?? "");
    await host.chats.setMemberSessionAsync(member, "session-1", false);
    await UnreadableRowsTests.changeAsync(host, damage, reply.id);

    const chat = await host.chats.findAsync(reply.chatId);
    const left = await Assert.throwsAsync(() => host.chats.removeMemberAsync(member), ServiceException);
    const reset = await Assert.throwsAsync(() => host.chats.resetProviderSessionsAsync("none"), ServiceException);
    const kept = await host.chats.findMemberAsync(member);
    await host.engine.reconcileAsync();
    await host.chats.resetProviderSessionsAsync("none");
    await host.engine.rewindAsync(new ChatRewindParams(reply.chatId, reply.id, false));
    const rewound = await host.chats.findMemberAsync(member);
    await host.chats.removeMemberAsync(member);

    const refusal = `${ErrorCode.Conflict} TeamRun can't read a reply that is still open in the chat "${chat?.title ?? ""}", so it can't tell whose reply it is. `
      + "Wait until that reply ends, or restart TeamRun, which ends it. Then try again.";
    Assert.areEqual(refusal, `${left.info.name} ${left.message}`);
    Assert.areEqual(refusal, `${reset.info.name} ${reset.message}`);
    Assert.areEqual("session-1", kept?.nativeSessionId);
    Assert.isNotNull(rewound);
    Assert.isNull(rewound.nativeSessionId);
    Assert.isNull(await host.chats.findMemberAsync(member));
  }

  @TestMethod
  @TestData("json_set(json, '$.teammateId', ' ' || char(9))")
  @TestData("json_remove(json, '$.teammateId')")
  @TestData("json_set(json, '$.teammateId', json('null'))")
  @TestData("json_set(json, '$.teammateName', '')")
  @TestData("json_remove(json, '$.teammateName')")
  public async keepsAMemberWhileAnOpenReplyNamesItsTeammateWithoutAUsableIdAndStillResetsProviders(damage: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reply = await OpenReply.createAsync(host);
    const member = new ChatMemberParams(reply.chatId, reply.teammateId ?? "");
    await host.chats.setMemberSessionAsync(member, "session-1", false);
    await UnreadableRowsTests.changeAsync(host, damage, reply.id);

    const chat = await host.chats.findAsync(reply.chatId);
    const left = await Assert.throwsAsync(() => host.chats.removeMemberAsync(member), ServiceException);
    await host.chats.resetProviderSessionsAsync("none");
    const kept = await host.chats.findMemberAsync(member);
    await host.engine.reconcileAsync();
    await host.chats.removeMemberAsync(member);

    const refusal = `${ErrorCode.Conflict} TeamRun can't read a reply that is still open in the chat "${chat?.title ?? ""}", so it can't tell whose reply it is. `
      + "Wait until that reply ends, or restart TeamRun, which ends it. Then try again.";
    Assert.areEqual(refusal, `${left.info.name} ${left.message}`);
    Assert.areEqual("session-1", kept?.nativeSessionId);
    Assert.isNull(await host.chats.findMemberAsync(member));
  }

  @TestMethod
  public async readsNoStepsFromAMessageWhoseJsonIsBroken(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reply = await OpenReply.createAsync(host);
    await UnreadableRowsTests.changeAsync(host, UnreadableRowsTests.cut, reply.id);

    const [record] = await host.context.database.connection.queryAsync(new SqlQuery(Resources.selectMessageById, [reply.id]));

    Assert.isDefined(record);
    Assert.areEqual(0, host.context.messageTable.reader.readDetails(record).length);
  }

  @TestMethod
  @TestData("m0")
  @TestData("m1")
  @TestData("m2")
  @TestData("%")
  public async leadsToEveryMessagePageByPageWhicheverItCannotRead(broken: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    for (const sequence of [0, 1, 2])
      await host.messages.insertAsync(new Message(`m${String(sequence)}`, chat.id, sequence, MessageAuthor.User, null, MessageStatus.Completed,
        [new MessageDetail(0, DetailKind.Text, "Hello", null, "t")], null, "t", null, "t"));
    await host.context.database.connection.executeAsync(new SqlQuery("UPDATE messages SET json = '{' WHERE id LIKE ?", [broken]));

    const older: string[] = [];
    const newer: string[] = [];
    for (let before: number | null = null, more = true; more && older.length < 5;) {
      const page = await host.messages.pageAsync(new MessagePageParams(chat.id, before, null, 1));
      older.push(...page.messages.map(t => t.id));
      before = page.messages[0]?.sequence ?? null;
      more = page.hasEarlier;
    }
    for (let after = 0, more = true; more && newer.length < 5;) {
      const page = await host.messages.pageAsync(new MessagePageParams(chat.id, null, after, 1));
      newer.push(...page.messages.map(t => t.id));
      after = page.messages[0]?.sequence ?? after;
      more = page.hasLater;
    }

    Assert.areEqual("m2,m1,m0", older.join());
    Assert.areEqual("m1,m2", newer.join());
    for (const id of ["m0", "m1", "m2"])
      Assert.areEqual(broken === id || broken === "%" ? 1 : 0, host.log.lines.filter(t => t.startsWith(`The saved message or approval ${id} `)).length);
  }

  @TestMethod
  @TestData("'{'", true)
  @TestData("json('[]')", false)
  @TestData("json_set(json, '$.details[0]', 'a plain step', '$.attachments', json('[\"x\"]'))", true)
  @TestData("json_set(json, '$.details', 'steps', '$.attachments', 5)", true)
  public async readsAReplyEveryWayBesideAMessageItCannotReadButNoSentFilesForTheSweep(change: string, mayNameFiles: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reply = await OpenReply.createAsync(host);
    await host.messages.insertAsync(new Message("other", reply.chatId, 0, MessageAuthor.Provider, null, MessageStatus.Completed, reply.details, reply.provenance, "t", "t", "t2",
      reply.attachments));
    const reads = new ReplyReads(host, reply);
    await UnreadableRowsTests.changeAsync(host, change, "other");

    for (const name of ReplyReads.NAMES.filter(t => t !== "files"))
      await reads.readAsync(name);
    const listed = await host.messages.listAsync(new MessageListParams(reply.chatId, null));
    const chat = await host.chats.findAsync(reply.chatId);
    Assert.isNotNull(chat);
    await host.messages.clearFinishedPlansAsync(chat);
    Assert.areEqual("other,reply-1", listed.map(t => t.id).join());
    if (mayNameFiles)
      await Assert.throwsAsync(() => reads.readAsync("files"), Error);
    else
      Assert.areEqual("[\"/data/a.txt\"]", await reads.readAsync("files"));
  }

  @TestMethod
  @TestData(70)
  @TestData(1_500)
  public async searchesRewindsLeavesAndDeletesAChatWithAMessageSavedTooDeep(levels: number): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reply = await OpenReply.createAsync(host);
    await host.messages.updateAsync(reply.withStatus(MessageStatus.Completed, "t2"));
    const payload = `${"{\"a\":".repeat(levels)}{}${"}".repeat(levels)}`;
    const saved = (await OpenReply.readStoredAsync(host.context)).replace("{\"command\":\"ls\"", `{"deep":${payload},"command":"ls"`);
    const saveAsync = (): Promise<unknown> => host.context.database.connection.executeAsync(new SqlQuery("UPDATE messages SET json = ? WHERE id = ?", [saved, reply.id]));
    await saveAsync();
    const add = (id: string, sequence: number): Promise<void> => host.messages.insertAsync(new Message(id, reply.chatId, sequence, MessageAuthor.User, null,
      MessageStatus.Completed, [new MessageDetail(0, DetailKind.Text, "Another needle", null, "t")], null, "t", null, "t"));
    await add("before", 0);
    await add("after", 2);

    const read = await host.messages.findAsync(reply.id);
    const hits = (await host.chats.searchMessagesAsync(new ChatSearchParams("needle", 10))).hits.map(t => t.messageId);
    const chats = await host.chats.searchAsync(new ChatSearchParams("needle", 10));
    const later = await host.engine.rewindAsync(new ChatRewindParams(reply.chatId, "after", false));
    const kept = await OpenReply.readStoredAsync(host.context);
    const rewound = await host.engine.rewindAsync(new ChatRewindParams(reply.chatId, reply.id, false));
    await host.messages.insertAsync(reply.withStatus(MessageStatus.Completed, "t2"));
    await saveAsync();
    await host.chats.removeMemberAsync(new ChatMemberParams(reply.chatId, reply.teammateId ?? ""));
    const members = await host.chats.listMembersAsync(new ChatIdParams(reply.chatId));
    await host.chats.deleteAsync(new ChatIdParams(reply.chatId));

    Assert.isTrue(saved.includes(payload));
    Assert.isTrue(JSON.stringify(read?.toJson()).includes("levels deep, so TeamRun left the rest out."));
    Assert.isTrue(hits.includes("before") && hits.includes("after"));
    Assert.areEqual(1, chats.hits.length);
    Assert.areEqual("after", later.removedMessageIds.join());
    Assert.areEqual(saved, kept);
    Assert.areEqual(reply.id, rewound.removedMessageIds.join());
    Assert.areEqual(0, members.length);
    Assert.isNull(await host.chats.findAsync(reply.chatId));
  }

  @TestMethod
  public async keepsEachStepsPlaceInThePartOfAReplyItLoads(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reply = await OpenReply.createAsync(host);
    const long = "x".repeat(ProtocolResources.messagePageLength);
    await host.messages.updateAsync(reply.withDetails([...[0, 1, 2, 3, 4, 5].map(t => new MessageDetail(t, DetailKind.Text, t === 2 ? long : `step ${String(t)}`, null, "t"))])
      .withStatus(MessageStatus.Completed, "t2"));
    await UnreadableRowsTests.changeAsync(host, "json_set(json, '$.details[3]', 'a plain step', '$.details[5]', 5)", reply.id);

    const loaded = await host.messages.readDetailsPageAsync(new MessageDetailsPageParams(reply.id, null));
    const earlier = await host.messages.readDetailsPageAsync(new MessageDetailsPageParams(reply.id, 2));

    Assert.areEqual("2,3,4,5", loaded?.details.map(t => t.sequence).join());
    Assert.areEqual("false,true,false,true", loaded?.details.map(t => t.isUnreadable).join());
    Assert.areEqual("0,1", earlier?.details.map(t => t.sequence).join());
  }

  private static posted(): QuestionAsk {
    return new QuestionAsk("msg-1", "request_user_input_async",
      [new ApprovalQuestion("0", "", "Which platform?", [new QuestionOption("Web", "")], false, true, false)]);
  }

  private static async paramsAsync(host: CoreHost, chatId: string, text: string): Promise<MessageSendParams> {
    return new MessageSendParams(chatId, text, new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id);
  }

  private static async changeAsync(host: CoreHost, change: string, id: string): Promise<void> {
    await host.context.database.connection.executeAsync(new SqlQuery(`UPDATE messages SET json = ${change} WHERE id = ?`, [id]));
  }
}
