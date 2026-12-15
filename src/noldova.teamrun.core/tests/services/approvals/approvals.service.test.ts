/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ChangeOperation } from "@noldova/context.data";
import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ChangeEntity } from "@noldova/teamrun.core";
import {
  Approval,
  ApprovalKind,
  ApprovalOption,
  ApprovalOutcome,
  ApprovalQuestion,
  ApprovalScope,
  ApprovalStatus,
  ChatIdParams,
  DetailKind,
  HiddenRequest,
  Message,
  MessageAuthor,
  MessageDetail,
  MessageStatus,
  QuestionOption
} from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";

@TestClass
export class ApprovalsServiceTests {
  private static readonly selectChats: string = "SELECT id || ':' || chatId AS chat FROM approvals ORDER BY id";
  private static readonly accept: ApprovalOption = new ApprovalOption("accept", "Allow", ApprovalOutcome.Approved, ApprovalScope.Once);

  @TestMethod
  public async insertsListsFindsAndUpdatesApprovals(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const other = await host.createChatAsync();
    await host.messages.insertAsync(ApprovalsServiceTests.message(chat.id, "m1"));
    await host.messages.insertAsync(ApprovalsServiceTests.message(other.id, "m2"));
    const first = ApprovalsServiceTests.approval("a1", "m1");
    const second = ApprovalsServiceTests.approval("a2", "m1");
    const elsewhere = ApprovalsServiceTests.approval("a3", "m2");

    await host.approvals.insertAsync(first);
    await host.approvals.insertAsync(second);
    await host.approvals.insertAsync(elsewhere);
    await host.approvals.updateAsync(second.withDecision("accept", "t2"));

    Assert.areEqual("a1", (await host.approvals.listAsync(new ChatIdParams(chat.id))).map(t => t.id).join(","));
    Assert.areEqual("a3", (await host.approvals.listAsync(new ChatIdParams(other.id))).map(t => t.id).join(","));
    Assert.areEqual("a1", (await host.approvals.listPendingAsync("m1")).map(t => t.id).join(","));
    Assert.areEqual(0, (await host.approvals.listAsync(new ChatIdParams(chat.id), "a1")).length);
    Assert.areEqual("a1,a3", (await host.approvals.listPendingAllAsync()).map(t => t.id).join(","));
    Assert.areEqual("a3", (await host.approvals.listPendingAllAsync(undefined, "a1")).map(t => t.id).join(","));
    Assert.areEqual("a1,a3", (await host.approvals.listPendingAllAsync(undefined, "gone")).map(t => t.id).join(","));
    Assert.areEqual(ApprovalStatus.Approved, (await host.approvals.findAsync("a2"))?.status);
    Assert.isNull(await host.approvals.findAsync("nope"));
    const changes = (await host.context.database.changeFeed.readAfterAsync(0)).filter(t => t.entity === ChangeEntity.Approval);
    Assert.areEqual(4, changes.length);
    Assert.areEqual(ChangeOperation.Update, changes.at(-1)?.operation);
  }

  @TestMethod
  public async keepsTypedTextOnlyInARequestThatWaitsAndNeverInTheChangeFeed(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await host.messages.insertAsync(ApprovalsServiceTests.message(chat.id, "m1"));
    const approval = new Approval("a1", "m1", ApprovalKind.Tool, "terminal_write", "Sends hunter2", { keys: "hunter2" }, [ApprovalsServiceTests.accept],
      ApprovalStatus.Pending, null, "t", null, [], null, false, new HiddenRequest("terminal_write", { keys: "••••••••" }));

    await host.approvals.insertAsync(approval);
    const waiting = await host.approvals.findAsync("a1");
    await host.approvals.updateAsync((waiting ?? approval).withCancellation("t2"));

    const ended = await host.approvals.findAsync("a1");
    const changes = (await host.context.database.changeFeed.readAfterAsync(0)).filter(t => t.entity === ChangeEntity.Approval);
    Assert.areEqual(JSON.stringify({ keys: "hunter2" }), JSON.stringify(waiting?.payload));
    Assert.areEqual(JSON.stringify(["terminal_write", { keys: "••••••••" }, "Cancelled"]),
      JSON.stringify([ended?.summary, ended?.payload, ended?.status]));
    Assert.areEqual(2, changes.length);
    Assert.isFalse(JSON.stringify(changes).includes("hunter2"));
  }

  @TestMethod
  public async listsAChatsQuestionsOfAnyStatusBesideItsPendingApprovals(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await host.messages.insertAsync(ApprovalsServiceTests.message(chat.id, "m1"));
    const question = new ApprovalQuestion("q", "Platform", "Which platform?", [new QuestionOption("Desktop app", "The window")], false, false, false);
    const asked = new Approval("a1", "m1", ApprovalKind.Question, "AskUserQuestion", "Which platform?", null, [ApprovalsServiceTests.accept],
      ApprovalStatus.Pending, null, "t", null, [question]);
    const decided = ApprovalsServiceTests.approval("a2", "m1");

    await host.approvals.insertAsync(asked);
    await host.approvals.insertAsync(decided);
    await host.approvals.updateAsync(asked.withCancellation("t2"));
    await host.approvals.updateAsync(decided.withDecision("accept", "t2"));

    Assert.areEqual("a1", (await host.approvals.listAsync(new ChatIdParams(chat.id))).map(t => t.id).join(","));
    Assert.areEqual(0, (await host.approvals.listPendingAsync("m1")).length);
  }

  @TestMethod
  public async listsAfterAnApprovalInTheOrderTheyWereStoredWhateverTheirIds(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await host.messages.insertAsync(ApprovalsServiceTests.message(chat.id, "m1"));
    for (const id of ["b2", "c3", "a1"])
      await host.approvals.insertAsync(ApprovalsServiceTests.approval(id, "m1"));

    Assert.areEqual("b2,c3,a1", (await host.approvals.listAsync(new ChatIdParams(chat.id))).map(t => t.id).join(","));
    Assert.areEqual("a1", (await host.approvals.listAsync(new ChatIdParams(chat.id), "c3")).map(t => t.id).join(","));
    Assert.areEqual("c3,a1", (await host.approvals.listPendingAllAsync(undefined, "b2")).map(t => t.id).join(","));
  }

  @TestMethod
  public async listsEveryRequestOfOneReplyOfAnyStatusOnlyInItsChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const other = await host.createChatAsync();
    await host.messages.insertAsync(ApprovalsServiceTests.message(chat.id, "m1"));
    await host.messages.insertAsync(ApprovalsServiceTests.message(chat.id, "m2", 1));
    for (const [id, messageId] of [["c3", "m1"], ["x9", "m2"], ["a1", "m1"], ["b2", "m1"]] as const)
      await host.approvals.insertAsync(ApprovalsServiceTests.approval(id, messageId));
    await host.approvals.updateAsync(ApprovalsServiceTests.approval("c3", "m1").withDecision("accept", "t2"));
    await host.approvals.updateAsync(ApprovalsServiceTests.approval("a1", "m1").withCancellation("t2"));

    Assert.areEqual("c3,a1,b2", (await host.approvals.listAsync(new ChatIdParams(chat.id), null, "m1")).map(t => t.id).join(","));
    Assert.areEqual("b2", (await host.approvals.listAsync(new ChatIdParams(chat.id), "a1", "m1")).map(t => t.id).join(","));
    Assert.areEqual("x9", (await host.approvals.listAsync(new ChatIdParams(chat.id), null, "m2")).map(t => t.id).join(","));
    Assert.areEqual("x9,b2", (await host.approvals.listAsync(new ChatIdParams(chat.id))).map(t => t.id).join(","));
    Assert.areEqual(0, (await host.approvals.listAsync(new ChatIdParams(other.id), null, "m1")).length);
  }

  @TestMethod
  public async storesEachApprovalWithItsMessagesChatAndDropsThemWithTheChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const other = await host.createChatAsync();
    await host.messages.insertAsync(ApprovalsServiceTests.message(chat.id, "m1"));
    await host.messages.insertAsync(ApprovalsServiceTests.message(other.id, "m2"));
    await host.approvals.insertAsync(ApprovalsServiceTests.approval("a1", "m1"));
    await host.approvals.insertAsync(ApprovalsServiceTests.approval("a2", "m2"));

    Assert.areEqual(`a1:${chat.id},a2:${other.id}`, await ApprovalsServiceTests.listChatsAsync(host));

    await host.chats.deleteAsync(new ChatIdParams(chat.id));

    Assert.areEqual(`a2:${other.id}`, await ApprovalsServiceTests.listChatsAsync(host));
    Assert.areEqual(0, (await host.approvals.listAsync(new ChatIdParams(chat.id))).length);
    Assert.areEqual("a2", (await host.approvals.listAsync(new ChatIdParams(other.id))).map(t => t.id).join(","));
  }

  private static async listChatsAsync(host: CoreHost): Promise<string> {
    return (await host.context.database.connection.queryAsync(new SqlQuery(ApprovalsServiceTests.selectChats))).map(t => t.readString("chat")).join(",");
  }

  private static message(chatId: string, id: string, sequence: number = 0): Message {
    return new Message(id, chatId, sequence, MessageAuthor.User, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Text, "Hi", null, "t")], null, "t", null, "t");
  }

  private static approval(id: string, messageId: string): Approval {
    return new Approval(id, messageId, ApprovalKind.Command, "commandExecution", "Run", null, [ApprovalsServiceTests.accept], ApprovalStatus.Pending, null, "t", null);
  }
}
