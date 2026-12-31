/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import "@noldova/context.core";
import { SqlQuery } from "@noldova/context.data.sql";
import { ServiceException } from "@noldova/teamrun.services";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import {
  ApprovalAsk, AttachmentNames, AttachmentStore, OwedRemovalKind, QuestionAsk, RequestDispatcher, Resources, SteerOutcome, TurnDetail, type TurnSteer
} from "@noldova/teamrun.core";
import {
  type Approval,
  ApprovalDecideParams,
  ApprovalKind,
  ApprovalOption,
  ApprovalOutcome,
  ApprovalQuestion,
  ApprovalScope,
  AttachmentInput,
  ChatIdParams,
  type Chat,
  ChatMemberParams,
  DetailKind,
  ErrorCode,
  EventName,
  Harness,
  type Message,
  type MessageAttachment,
  MessageAuthor,
  MessageDelivery,
  MessageIdParams,
  MessageListParams,
  MessageSender,
  MessageSendParams,
  MessageStatus,
  MethodName,
  OrganizationChat,
  OrganizationParent,
  PersonAnswerParams,
  ProviderEnabledParams,
  QuestionAnswer,
  QuestionOption,
  Request,
  RequestedSettings,
  Resources as ProtocolResources,
  SenderEnvironment,
  type Teammate,
  TeammateCreateParams,
  TeammatePlaceParams,
  WaitingMessage,
  WaitingMessageAddParams,
  WaitingMessageEditParams,
  WaitingMessageIdParams,
  WaitingMessagesPayload,
  SteerHold
} from "@noldova/teamrun.protocol";
import { BoundedWait } from "../../fixtures/bounded-wait.fixture.js";
import { ChangeSignal } from "../../fixtures/change-signal.fixture.js";
import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { FullDisk } from "../../fixtures/full-disk.fixture.js";
import { Listed } from "../../fixtures/listed.fixture.js";

@TestClass
export class WaitingSendsTests {
  private static readonly allowUpdates: string = "DROP TRIGGER IF EXISTS refused";
  private static readonly refusal: string = "Error ERR_SQLITE_ERROR";

  @TestMethod
  public async steersAWaitingMessageIntoTheRunningReplyAndKeepsItInTheChatOnce(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const steers: TurnSteer[] = [];
    const release = WaitingSendsTests.offerSteer(host, t => {
      steers.push(t);
      return Promise.resolve(true);
    });
    const first = await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "First"));
    await host.adapter.requested(1);
    const prepared = host.engine.prepareAttachment(new AttachmentInput("a.txt", "text/plain", "YQ==", null));

    const added = await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.withFileAsync(host, chat.id, "Look at this too", prepared),
      MessageDelivery.Steer));
    await host.until("the steered message", async () => await WaitingSendsTests.sentAsync(host, chat.id) === "First,Look at this too");
    const steered = (await host.messages.listAsync(new MessageListParams(chat.id, null))).find(t => t.details[0]?.text === "Look at this too");
    const waiting = (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.length;
    release();
    await host.engine.waitForIdle();
    await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "Next"));
    await host.engine.waitForIdle();

    Assert.areEqual(1, steers.length);
    Assert.areEqual(AttachmentStore.formatPrompt("Look at this too", steered?.attachments ?? []), steers[0]?.text);
    Assert.areEqual(steered?.attachments[0]?.path, steers[0]?.attachments[0]?.path);
    Assert.isTrue(existsSync(steered?.attachments[0]?.path ?? ""));
    Assert.isFalse(existsSync(join(host.directory.path, "attachments", "waiting-files", chat.id, added.id)));
    Assert.areEqual(JSON.stringify({ [Resources.steeredIntoField]: first.replies[0]?.id }), JSON.stringify(steered?.details[0]?.payload ?? null));
    Assert.areEqual(0, waiting);
    Assert.areEqual(2, host.adapter.requests.length);
    Assert.areEqual("New messages for @Helper since your last reply:\n\nUser: Next", host.adapter.requests[1]?.prompt);
    Assert.isTrue(host.adapter.requests[1]?.freshPrompt?.includes("Look at this too") === true, String(host.adapter.requests[1]?.freshPrompt));
  }

  @TestMethod
  public async showsTheAnswerToThePersonsMessagesWordForWordOnceForAllAndRefusesOneWithoutAMessage(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const release = WaitingSendsTests.offerSteer(host, () => Promise.resolve(true));
    await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "First"));
    await host.adapter.requested(1);
    const token = SenderEnvironment.read(host.adapter.requests[0]?.environment ?? {}) ?? String.empty;
    const refusals: (string | undefined)[] = [];
    const answerAsync = async (text: string): Promise<void> => {
      const response = await host.dispatcher.dispatch(new Request("r1", MethodName.PersonAnswer, new PersonAnswerParams(token, text).toJson()));
      refusals.push(response.info?.name);
    };
    const steerAsync = async (text: string, sent: string): Promise<void> => {
      await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.paramsAsync(host, chat.id, text), MessageDelivery.Steer));
      await host.until(`the message ${text}`, async () => await WaitingSendsTests.sentAsync(host, chat.id) === sent);
    };

    await answerAsync("Too early.");
    await steerAsync("One", "First,One");
    await steerAsync("Two", "First,One,Two");
    await answerAsync("**Both**,\n\n- yes");
    await answerAsync("Progress.");
    await steerAsync("Three", "First,One,Two,Three");
    host.adapter.lastListener?.onThinking();
    const thoughtBefore = host.listener.count(EventName.ReplyThinking);
    await answerAsync("Third.");
    host.adapter.lastListener?.onThinking();
    const thoughtAfter = host.listener.count(EventName.ReplyThinking);
    release();
    await host.engine.waitForIdle();
    await answerAsync("Too late.");

    const reply = (await host.messages.listAsync(new MessageListParams(chat.id, null))).find(t => t.author === MessageAuthor.Provider);
    Assert.areEqual(JSON.stringify([ErrorCode.Conflict, undefined, ErrorCode.Conflict, undefined, ErrorCode.Unauthorized]),
      JSON.stringify(refusals));
    Assert.areEqual("1,2", [thoughtBefore, thoughtAfter].join(","));
    Assert.areEqual(JSON.stringify([["Text", "**Both**,\n\n- yes"], ["Text", "Third."]]), JSON.stringify(reply?.details
      .filter(t => JSON.stringify(t.payload) === JSON.stringify({ [ProtocolResources.answersPersonField]: true })).map(t => [t.kind, t.text])));
  }

  @TestMethod
  public async letsEachMessageTheProviderQueuedGetItsOwnAnswerOnceItsModelGotIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const reads: PromiseWithResolvers<void>[] = [];
    const release = WaitingSendsTests.offerSteer(host, t => {
      const read = Promise.withResolvers<void>();
      reads.push(read);
      host.adapter.lastListener?.onSteerQueued?.(t, read.promise);
      return Promise.resolve(true);
    });
    await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "First"));
    await host.adapter.requested(1);
    const token = SenderEnvironment.read(host.adapter.requests[0]?.environment ?? {}) ?? String.empty;
    const refusals: (string | undefined)[] = [];
    const answerAsync = async (text: string): Promise<void> => {
      const response = await host.dispatcher.dispatch(new Request("r1", MethodName.PersonAnswer, new PersonAnswerParams(token, text).toJson()));
      refusals.push(response.info?.name);
    };
    for (const text of ["One", "Two"])
      await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.paramsAsync(host, chat.id, text), MessageDelivery.Steer));
    await host.until("both messages", async () => await WaitingSendsTests.sentAsync(host, chat.id) === "First,One,Two");

    await answerAsync("Too early.");
    for (const [index, read] of reads.entries()) {
      read.resolve();
      await read.promise;
      await answerAsync(`Answer ${String(index + 1)}`);
      await answerAsync("Progress.");
    }
    release();
    await host.engine.waitForIdle();

    const reply = (await host.messages.listAsync(new MessageListParams(chat.id, null))).find(t => t.author === MessageAuthor.Provider);
    Assert.areEqual(JSON.stringify([ErrorCode.Conflict, undefined, ErrorCode.Conflict, undefined, ErrorCode.Conflict]), JSON.stringify(refusals));
    Assert.areEqual("Answer 1,Answer 2", reply?.details.filter(t => t.text.startsWith("Answer")).map(t => t.text).join());
  }

  @TestMethod
  public async keepsTheCallThatAnswersThePersonAndItsResultOutOfTheReplysSteps(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.holdTurn = async () => {
      for (const detail of [
        new TurnDetail(DetailKind.Note, "Answer", { tool: "mcp__teamrun__teamrun_answer_person", toolUseId: "u1", servedTool: Resources.answerPersonTool }, "i1"),
        new TurnDetail(DetailKind.Note, "Shown to the person.", { toolUseId: "u1", isError: false }, null),
        new TurnDetail(DetailKind.Note, "Answer again", { status: "completed" }, "i1"),
        new TurnDetail(DetailKind.Note, "Listed", { tool: "mcp__teamrun__teamrun_list_chats", toolUseId: "u2", servedTool: "teamrun_list_chats" }, "i2"),
        new TurnDetail(DetailKind.Note, "A note", null, null)])
        await host.adapter.lastListener?.onDetailAsync(detail);
    };

    await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "First"));
    await host.engine.waitForIdle();

    const reply = (await host.messages.listAsync(new MessageListParams(chat.id, null))).find(t => t.author === MessageAuthor.Provider);
    Assert.areEqual("Listed,A note", reply?.details.filter(t => t.kind === DetailKind.Note).map(t => t.text).join());
  }

  @TestMethod
  public async neverSteersAWaitingMessageFromAnotherClientAndSendsItAsTheCommandLinesAfterTheCardOnceTheReplyEnds(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const steers: string[] = [];
    const release = WaitingSendsTests.offerSteer(host, t => {
      steers.push(t.text);
      return Promise.resolve(true);
    });
    await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "First"));
    await host.adapter.requested(1);

    const outside = await WaitingSendsTests.paramsAsync(host, chat.id, "From outside");
    await host.engine.addWaitingAsync(new WaitingMessageAddParams(outside, MessageDelivery.Steer), true);
    await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.paramsAsync(host, chat.id, "Mine"), MessageDelivery.Steer));
    await host.until("the person's steer", async () => await WaitingSendsTests.sentAsync(host, chat.id) === "First,Mine");
    const waiting = (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.map(t => t.message.text);
    release();
    await host.until("the command line's card", async () => (await WaitingSendsTests.cardsAsync(host, chat.id)).length === 1);
    const [card] = await WaitingSendsTests.cardsAsync(host, chat.id);
    Assert.isDefined(card);
    const requested = host.adapter.requests.length;
    await host.engine.decideAsync(new ApprovalDecideParams(card.id, Resources.allowOnceOptionId));
    await host.engine.waitForIdle();

    const sent = (await host.messages.listAsync(new MessageListParams(chat.id, null))).filter(t => t.author === MessageAuthor.User);
    Assert.areEqual(JSON.stringify(["Mine", ["From outside"], 1]), JSON.stringify([steers.join(), waiting, requested]));
    Assert.areEqual(Resources.formatCommandLineModeRequest("Helper", "its provider's default mode"),
      card.summary);
    Assert.areEqual(JSON.stringify([null, null, MessageSender.fromCommandLine(chat.id).toJson()]),
      JSON.stringify(sent.map(t => Object.isNull(t.sender) ? null : t.sender.toJson())));
    Assert.areEqual("First,Mine,From outside", await WaitingSendsTests.sentAsync(host, chat.id));
    const prompt = String(host.adapter.requests.map(t => t.prompt).at(-1));
    Assert.isTrue(prompt.includes(Resources.commandLineSenderPrefix), prompt);
  }

  @TestMethod
  public async keepsAHeldSteerInItsPlaceWithWhyItWaitsAndHandsBothInOrderOnceTheReplyTakesThem(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const steers: string[] = [];
    const release = WaitingSendsTests.holdFirst(host);
    WaitingSendsTests.notifyOnEvents(host);
    await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "First"));
    await host.adapter.requested(1);
    const listAsync = async (): Promise<string> => (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages
      .map(t => `${t.message.text}:${t.delivery}:${String(t.hold)}`).join();

    host.adapter.lastListener?.onSteerable?.(null, SteerHold.Tool);
    await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.paramsAsync(host, chat.id, "One"), MessageDelivery.Steer));
    await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.paramsAsync(host, chat.id, "Two"), MessageDelivery.Steer));
    await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.paramsAsync(host, chat.id, "Later"), MessageDelivery.Queue));
    const waiting = await listAsync();
    host.adapter.lastListener?.onSteerable?.(null, SteerHold.Question);
    const asking = await listAsync();
    let isHeld = true;
    host.adapter.lastListener?.onSteerable?.(t => {
      steers.push(`${t.text}:${isHeld}`);
      return Promise.resolve(isHeld ? SteerOutcome.Held : true);
    });
    await host.until("the held try", () => steers.length > 0);
    await host.until("the held message back", async () => await listAsync() === "One:Steer:null,Two:Steer:null,Later:Queue:null");
    isHeld = false;
    host.adapter.lastListener?.onSteerable?.(null, SteerHold.Tool);
    host.adapter.lastListener?.onSteerable?.(t => {
      steers.push(t.text);
      return Promise.resolve(true);
    });
    await host.until("both steers", async () => steers.includes("Two") && await listAsync() === "Later:Queue:null");
    release();
    await host.engine.waitForIdle();

    Assert.areEqual("One:Steer:Tool,Two:Steer:Tool,Later:Queue:null", waiting);
    Assert.areEqual("One:Steer:Question,Two:Steer:Question,Later:Queue:null", asking);
    Assert.areEqual("One,Two", steers.filter(t => !t.includes(":")).join());
    Assert.areEqual("First,One,Two,Later", await WaitingSendsTests.sentAsync(host, chat.id));
  }

  @TestMethod
  public async queuesASteerTheReplyRefusesAndSendsItOnceTheReplyEnds(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const steers: string[] = [];
    const release = WaitingSendsTests.offerSteer(host, t => {
      steers.push(t.text);
      return Promise.resolve(false);
    });
    await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "First"));
    await host.adapter.requested(1);

    const added = await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.paramsAsync(host, chat.id, "Refused"), MessageDelivery.Steer));
    await host.until("the refused steer", async () => (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages[0]?.delivery === MessageDelivery.Queue);
    const queued = (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.map(t => `${t.id}:${t.createdAt}`).join();
    release();
    await host.adapter.requested(2);
    await host.engine.waitForIdle();

    Assert.areEqual("Refused", steers.join());
    Assert.areEqual(`${added.id}:${added.createdAt}`, queued);
    Assert.areEqual("First,Refused", await WaitingSendsTests.sentAsync(host, chat.id));
    Assert.isTrue(host.adapter.requests[1]?.prompt.includes("Refused") === true, String(host.adapter.requests[1]?.prompt));
  }

  @TestMethod
  public async keepsASteerWhoseAnswerIsLostForThePersonEvenWhenTheLogFailsToo(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const release = WaitingSendsTests.offerSteer(host, () => Promise.reject(new Error("The answer came too late")));
    const first = await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "First"));
    await host.adapter.requested(1);
    const unknown = Resources.formatSteerUnknown(first.replies[0]?.id ?? "", "Error");
    const write = host.log.write.bind(host.log);
    host.log.write = line => {
      write(line);
      if (line === unknown)
        throw new Error("The log is full");
    };

    const added = await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.paramsAsync(host, chat.id, "Lost"), MessageDelivery.Steer));
    await host.until("the lost answer", () => host.log.lines.includes(unknown));
    release();
    await host.engine.waitForIdle();
    host.log.write = write;
    const waiting = (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.map(t => `${t.id}|${t.delivery}|${t.failure ?? ""}`).join();

    Assert.areEqual(`${added.id}|${MessageDelivery.Steer}|${Resources.steerUncertain}`, waiting);
    Assert.areEqual(1, host.adapter.requests.length);
    Assert.areEqual("First", await WaitingSendsTests.sentAsync(host, chat.id));
    Assert.areEqual(Resources.formatWaitingMessageNotSent(chat.id, "Error"), host.log.besidesSessions.at(-1));
  }

  @TestMethod
  public async dropsTheCopiesOfEveryLostSteerOfAnEditedMessageOnceTheChatIsIdle(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const steers: TurnSteer[] = [];
    const release = WaitingSendsTests.offerSteer(host, t => {
      steers.push(t);
      return Promise.reject(new Error("The answer came too late"));
    });
    await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "First"));
    await host.adapter.requested(1);
    const prepared = host.engine.prepareAttachment(new AttachmentInput("a.txt", "text/plain", "YQ==", null));
    const added = await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.withFileAsync(host, chat.id, "Unanswered", prepared), MessageDelivery.Steer));
    await host.until("the first uncertain steer", async () => (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages[0]?.failure === Resources.steerUncertain);
    const again = host.engine.prepareAttachment(new AttachmentInput("b.txt", "text/plain", "Yg==", null));

    await host.engine.editWaitingAsync(new WaitingMessageEditParams(added.id, await WaitingSendsTests.withFileAsync(host, chat.id, "Edited", again)));
    await host.until("the second uncertain steer", async () => steers.length === 2
      && (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages[0]?.failure === Resources.steerUncertain);
    const copies = steers.map(t => t.attachments[0]?.path ?? "");
    const readable = copies.map(t => existsSync(t)).join();
    release();
    await host.engine.waitForIdle();

    Assert.areEqual(2, new Set(copies).size);
    Assert.areEqual("true,true", readable);
    Assert.areEqual("false,false", copies.map(t => existsSync(t)).join());
  }

  @TestMethod
  public async logsTheCopiesOfALostSteerThatCannotBeRemovedAndGoesOn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const release = WaitingSendsTests.offerSteer(host, () => Promise.reject(new Error("The answer came too late")));
    await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "First"));
    await host.adapter.requested(1);
    const prepared = host.engine.prepareAttachment(new AttachmentInput("a.txt", "text/plain", "YQ==", null));
    const added = await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.withFileAsync(host, chat.id, "Unanswered", prepared), MessageDelivery.Steer));
    await host.until("the uncertain steer", async () => (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages[0]?.failure === Resources.steerUncertain);
    host.attachments.discard = () => {
      throw new Error("The file is busy");
    };

    release();
    await host.engine.waitForIdle();

    Assert.areEqual(1, host.log.lines.filter(t => t === Resources.formatWaitingFilesNotRemoved(added.id, "Error")).length, host.log.lines.join("|"));
    Assert.areEqual(added.id, (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.map(t => t.id).join());
  }

  @TestMethod
  public async keepsASteerTheReplyNeverAnsweredForThePersonAndNeverSendsItByItself(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const steers: TurnSteer[] = [];
    const release = WaitingSendsTests.offerSteer(host, t => {
      steers.push(t);
      return Promise.reject(new Error("The answer came too late"));
    });
    const first = await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "First"));
    await host.adapter.requested(1);
    const prepared = host.engine.prepareAttachment(new AttachmentInput("a.txt", "text/plain", "YQ==", null));

    const added = await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.withFileAsync(host, chat.id, "Unanswered", prepared), MessageDelivery.Steer));
    await host.until("the uncertain steer", async () => (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages[0]?.failure === Resources.steerUncertain);
    const copy = steers[0]?.attachments[0]?.path ?? "";
    const readable = existsSync(copy);
    release();
    await host.engine.waitForIdle();
    const waiting = (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.map(t => `${t.id}|${t.delivery}|${t.failure ?? ""}`).join();
    const requests = host.adapter.requests.length;
    const kept = existsSync(copy);
    await host.engine.sendWaitingNowAsync(new WaitingMessageIdParams(added.id));
    await host.adapter.requested(2);
    await host.engine.waitForIdle();

    Assert.areEqual(`${added.id}|${MessageDelivery.Steer}|${Resources.steerUncertain}`, waiting);
    Assert.areEqual(1, requests);
    Assert.isTrue(readable);
    Assert.isFalse(kept);
    Assert.areEqual(1, steers.length);
    Assert.areEqual("First,Unanswered", await WaitingSendsTests.sentAsync(host, chat.id));
    Assert.areEqual(1, host.log.lines.filter(t => t === Resources.formatSteerUnknown(first.replies[0]?.id ?? "", "Error")).length, host.log.lines.join("\n"));
  }

  @TestMethod
  public async sendsASteerRefusedAfterTheReplyEndedBeforeAMessageQueuedBehindIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const answer = Promise.withResolvers<boolean>();
    const steers: string[] = [];
    const release = WaitingSendsTests.offerSteer(host, t => {
      steers.push(t.text);
      return answer.promise;
    });
    const first = await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "First"));
    await host.adapter.requested(1);
    const steered = await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.paramsAsync(host, chat.id, "Steered"), MessageDelivery.Steer));
    await host.until("the steer in flight", () => steers.length === 1);
    const queued = await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.paramsAsync(host, chat.id, "Queued"), MessageDelivery.Queue));

    release();
    await host.until("the reply's end", async () => (await host.messages.findAsync(first.replies[0]?.id ?? ""))?.status === MessageStatus.Completed);
    const requestsAtTheEnd = host.adapter.requests.length;
    answer.resolve(false);
    await host.adapter.requested(3);
    await host.engine.waitForIdle();

    Assert.areEqual(1, requestsAtTheEnd);
    Assert.isTrue(steered.createdAt < queued.createdAt, `${steered.createdAt} ${queued.createdAt}`);
    Assert.areEqual("First,Steered,Queued", await WaitingSendsTests.sentAsync(host, chat.id));
    Assert.areEqual("Steered|Queued", host.adapter.requests.slice(1).map(t => t.prompt.includes("Steered") ? "Steered" : t.prompt.includes("Queued") ? "Queued" : t.prompt).join("|"));
  }

  @TestMethod
  public async waitsForAReplyToOfferASteerAndQueuesOneWhoseFileIsGone(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const steers: string[] = [];
    const gate = Promise.withResolvers<void>();
    WaitingSendsTests.notifyOnEvents(host);
    host.adapter.holdTurn = () => host.adapter.requests.length === 1 ? gate.promise : Promise.resolve();
    await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "First"));
    await host.adapter.requested(1);
    const prepared = host.engine.prepareAttachment(new AttachmentInput("a.txt", "text/plain", "YQ==", null));
    await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.paramsAsync(host, chat.id, "Later"), MessageDelivery.Steer));
    const gone = await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.withFileAsync(host, chat.id, "Gone file", prepared),
      MessageDelivery.Steer));
    rmSync(join(host.directory.path, "attachments", "waiting-files", chat.id, gone.id), { recursive: true, force: true });
    const before = (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.map(t => t.delivery).join();

    host.adapter.lastListener?.onSteerable?.(t => {
      steers.push(t.text);
      return Promise.resolve(true);
    });
    await host.until("the gone file's refusal", async () => (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.map(t => t.delivery).join()
      === MessageDelivery.Queue);
    gate.resolve();
    await host.engine.waitForIdle();
    const after = (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages;

    Assert.areEqual(`${MessageDelivery.Steer},${MessageDelivery.Steer}`, before);
    Assert.areEqual("Later", steers.join());
    Assert.areEqual(1, host.adapter.requests.length);
    Assert.areEqual(`${gone.id}|${MessageDelivery.Queue}|true`, after.map(t => `${t.id}|${t.delivery}|${!Object.isNull(t.failure)}`).join());
    Assert.areEqual(2, host.log.lines.filter(t => t.startsWith(`A waiting message in the chat ${chat.id} wasn't sent: `)).length, host.log.lines.join("\n"));
  }

  @TestMethod
  public async keepsASteeredMessageUntilTheReplyEndsWithoutTryingAgainAtOnceWhenItCantBeTakenOff(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const steers: string[] = [];
    const release = WaitingSendsTests.offerSteer(host, t => {
      steers.push(t.text);
      return Promise.resolve(true);
    });
    await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "First"));
    await host.adapter.requested(1);
    await new Promise(resolve => setImmediate(resolve));
    const connection = host.context.database.connection;
    const allow = new SqlQuery(WaitingSendsTests.allowUpdates);
    await WaitingSendsTests.refuseHandOverAsync(host);
    const write = host.log.write.bind(host.log);
    host.log.write = line => {
      write(line);
      if (host.log.lines.length === 50)
        void connection.executeAsync(allow);
    };

    await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.paramsAsync(host, chat.id, "Steered"), MessageDelivery.Steer));
    await new Promise(resolve => setImmediate(resolve));

    Assert.areEqual(Resources.formatSteeredMessageNotKept(chat.id, "Error ERR_SQLITE_ERROR"), host.log.lines.join("\n"));
    Assert.areEqual(MessageDelivery.Steer, (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.map(t => t.delivery).join());
    await connection.executeAsync(allow);
    release();
    await host.adapter.requested(2);
    await host.engine.waitForIdle();
    Assert.areEqual("", steers.join());
    Assert.areEqual("First,Steered", await WaitingSendsTests.sentAsync(host, chat.id));
  }

  @TestMethod
  public async steersOnlyIntoTheReplyOfATeammateItNames(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const provider = await host.createProviderAsync();
    const alice = await host.teammates.createAsync(new TeammateCreateParams("Alice", null, provider.id, Harness.Provider, null, null));
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", null, provider.id, Harness.Provider, null, null));
    const providerId = (await host.providerOfAsync()).id;
    const steers: string[] = [];
    const release = WaitingSendsTests.offerSteer(host, t => {
      steers.push(t.text);
      return Promise.resolve(true);
    });
    const addAsync = async (text: string, mentioned: readonly string[], responder: string | null): Promise<WaitingMessage> => {
      const named = mentioned.length > 0 || !Object.isNull(responder);
      return host.engine.addWaitingAsync(new WaitingMessageAddParams(await host.askAsync(new MessageSendParams(chat.id, text, null, null, [], mentioned, responder),
        named ? null : new RequestedSettings("fake", null, null), named ? null : providerId), MessageDelivery.Steer));
    };
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice look", null, null, [], [alice.id]));
    await host.adapter.requested(1);

    await addAsync("@Bob too", [bob.id], null);
    await addAsync("For @Alice", [alice.id], null);
    await host.until("Alice's steer", () => steers.length === 1);
    await addAsync("Answer, Alice", [], alice.id);
    await host.until("the answer's steer", () => steers.length === 2);
    await addAsync("Anyone", [], null);
    await host.until("the plain steer", () => steers.length === 3);
    release();
    await host.adapter.requested(2);
    await host.engine.waitForIdle();

    Assert.areEqual("For @Alice,Answer, Alice,Anyone", steers.join());
    Assert.areEqual(alice.id, (await host.messages.listAsync(new MessageListParams(chat.id, null))).find(t => t.details[0]?.text === "For @Alice")?.mentions[0]?.teammateId);
    Assert.areEqual(2, host.adapter.requests.length);
    Assert.isTrue(host.adapter.requests[1]?.prompt.includes("@Bob too") === true, String(host.adapter.requests[1]?.prompt));
    Assert.areEqual(bob.id, (await host.messages.listAsync(new MessageListParams(chat.id, null))).filter(t => t.author === MessageAuthor.Provider).at(-1)?.teammateId);
  }

  @TestMethod
  @TestData("@Bob look", "Alice", null, false, "Alice,Bob")
  @TestData("@Alice look", "Bob", null, true, "Alice")
  @TestData("@Alice @Bob look", "Alice", null, false, "Alice,Alice,Bob")
  @TestData("@Bob @Alice look", "Bob", null, false, "Alice,Alice,Bob")
  @TestData("Look", "Bob", null, false, "Alice,Bob")
  @TestData("Look", "Bob", "Alice", true, "Alice")
  @TestData("Look", "Alice", "Bob", false, "Alice,Bob")
  @TestData("@Alice look", "Alice", "Bob", false, "Alice,Alice,Bob")
  public async steersPastTheChosenTeammateWhenAMessageNamesOthers(text: string, chosen: string, flagged: string | null, steers: boolean,
    answered: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const provider = await host.createProviderAsync();
    const members: Teammate[] = [];
    for (const name of ["Alice", "Bob"])
      members.push(await host.teammates.createAsync(new TeammateCreateParams(name, null, provider.id, Harness.Provider, null, null)));
    for (const member of members)
      await host.chats.addMemberAsync(new ChatMemberParams(chat.id, member.id));
    const memberOf = (name: string): Teammate => Listed.at(members.filter(t => t.name === name), 0);
    const steered: string[] = [];
    const release = WaitingSendsTests.offerSteer(host, t => {
      steered.push(t.text);
      return Promise.resolve(true);
    });
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice start", null, null, [], [memberOf("Alice").id]));
    await host.adapter.requested(1);
    const running = Listed.at((await host.messages.listAsync(new MessageListParams(chat.id, null))).filter(t => t.author === MessageAuthor.Provider), 0);
    const flags = Object.isNull(flagged) ? []
      : [(await host.personFlags.addAsync(running.withTeammate(memberOf(flagged).id, flagged), "Which branch?")).id];

    const mentioned = members.filter(t => text.includes(`@${t.name}`)).toSorted((t, u) => text.indexOf(t.name) - text.indexOf(u.name)).map(t => t.id);
    await host.engine.addWaitingAsync(new WaitingMessageAddParams(new MessageSendParams(chat.id, text, null, null, [], mentioned, memberOf(chosen).id,
      null, false, flags), MessageDelivery.Steer));
    await host.engine.addWaitingAsync(new WaitingMessageAddParams(new MessageSendParams(chat.id, "@Alice next", null, null, [], [memberOf("Alice").id]),
      MessageDelivery.Steer));
    await host.until("the steer after it", () => steered.includes("@Alice next"));
    release();
    await host.engine.waitForIdle();
    const messages = await host.messages.listAsync(new MessageListParams(chat.id, null));

    Assert.areEqual(steers ? 2 : 1, steered.length);
    Assert.areEqual(answered, messages.filter(t => t.author === MessageAuthor.Provider)
      .map(t => members.find(u => u.id === t.teammateId)?.name ?? "someone else").toSorted().join());
    Assert.areEqual(1, messages.filter(t => t.details[0]?.text === text).length);
    Assert.areEqual(0, (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.length);
    Assert.areEqual(0, (await host.personFlags.listAsync()).length);
  }

  @TestMethod
  @TestData("Look", "Bob", "Alice", "Tool")
  @TestData("Look", "Alice", "Bob", "null")
  @TestData("@Alice look", "Alice", "Bob", "null")
  @TestData("@Alice look", "Bob", null, "Tool")
  @TestData("@Bob look", "Alice", null, "null")
  public async saysWhyASteerWaitsOnlyByTheReplyOfTheTeammateItIsFor(text: string, chosen: string, flagged: string | null, hold: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const provider = await host.createProviderAsync();
    const members: Teammate[] = [];
    for (const name of ["Alice", "Bob"])
      members.push(await host.teammates.createAsync(new TeammateCreateParams(name, null, provider.id, Harness.Provider, null, null)));
    for (const member of members)
      await host.chats.addMemberAsync(new ChatMemberParams(chat.id, member.id));
    const memberOf = (name: string): Teammate => Listed.at(members.filter(t => t.name === name), 0);
    const release = WaitingSendsTests.holdFirst(host);
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice start", null, null, [], [memberOf("Alice").id]));
    await host.adapter.requested(1);
    host.adapter.lastListener?.onSteerable?.(null, SteerHold.Tool);
    const running = Listed.at((await host.messages.listAsync(new MessageListParams(chat.id, null))).filter(t => t.author === MessageAuthor.Provider), 0);
    const flags = Object.isNull(flagged) ? []
      : [(await host.personFlags.addAsync(running.withTeammate(memberOf(flagged).id, flagged), "Which branch?")).id];

    await host.engine.addWaitingAsync(new WaitingMessageAddParams(new MessageSendParams(chat.id, text, null, null, [],
      members.filter(t => text.includes(`@${t.name}`)).map(t => t.id), memberOf(chosen).id, null, false, flags), MessageDelivery.Steer));
    const holds = (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.map(t => String(t.hold));
    release();
    await host.engine.waitForIdle();

    Assert.areEqual(hold, holds.join());
  }

  @TestMethod
  public async steersOneMessageAtATimeAndLeavesFailedOnesNamedOnesAndOtherChatsAlone(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const other = await host.createChatAsync(project);
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", null, (await host.createProviderAsync()).id, Harness.Provider, null, null));
    const providerId = (await host.providerOfAsync()).id;
    const steers: string[] = [];
    const held = Promise.withResolvers<boolean>();
    const gate = Promise.withResolvers<void>();
    WaitingSendsTests.notifyOnEvents(host);
    host.adapter.holdTurn = request => {
      if (request === host.adapter.requests[0])
        host.adapter.lastListener?.onSteerable?.(t => {
          steers.push(t.text);
          ChangeSignal.notify();
          return steers.length === 1 ? held.promise : Promise.resolve(true);
        });
      return request === host.adapter.requests[0] || request === host.adapter.requests[1] ? gate.promise : Promise.resolve();
    };
    const failed = new WaitingMessage("waiting-failed", MessageDelivery.Steer, await WaitingSendsTests.paramsAsync(host, chat.id, "Failed"), "2026-11-03T00:00:00.000Z",
      "It failed before");
    await host.context.database.connection.executeAsync(new SqlQuery("INSERT INTO waitingMessages (id, chatId, json, updatedAt) VALUES (?, ?, ?, 't')",
      [failed.id, chat.id, JSON.stringify(failed.toJson())]));
    await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "First"));
    await host.adapter.requested(1);
    await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, other.id, "Other first"));
    await host.adapter.requested(2);

    const steerAsync = async (chatId: string, text: string, mentioned: readonly string[] = []): Promise<WaitingMessage> => host.engine.addWaitingAsync(new WaitingMessageAddParams(
      await host.askAsync(new MessageSendParams(chatId, text, null, null, [], mentioned),
        new RequestedSettings("fake", null, null), providerId), MessageDelivery.Steer));
    await steerAsync(chat.id, "One");
    await host.until("the first steer", () => steers.length === 1);
    await steerAsync(chat.id, "Two");
    await steerAsync(chat.id, "@Bob named", [bob.id]);
    await steerAsync(other.id, "Elsewhere");
    const whileHeld = steers.join();
    held.resolve(true);
    await host.until("the second steer", () => steers.length === 2);
    gate.resolve();
    await host.engine.waitForIdle();

    Assert.areEqual("One", whileHeld);
    Assert.areEqual("One,Two", steers.join());
    Assert.areEqual("First,One,Two,@Bob named", await WaitingSendsTests.sentAsync(host, chat.id));
    Assert.areEqual("Other first,Elsewhere", await WaitingSendsTests.sentAsync(host, other.id));
    Assert.areEqual(failed.id, (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.map(t => t.id).join());
  }

  @TestMethod
  public async steersAMessageItCouldntTakeOffOnceMoreWhenAnotherIsRemovedWhileTheReplyRuns(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const steers: string[] = [];
    const release = WaitingSendsTests.offerSteer(host, t => {
      steers.push(t.text);
      return Promise.resolve(true);
    });
    await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "First"));
    await host.adapter.requested(1);
    const queued = await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.paramsAsync(host, chat.id, "Queued"), MessageDelivery.Queue));
    await WaitingSendsTests.refuseHandOverAsync(host);
    await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.paramsAsync(host, chat.id, "Steered"), MessageDelivery.Steer));
    const notKept = Resources.formatSteeredMessageNotKept(chat.id, WaitingSendsTests.refusal);
    await host.until("the failed try", () => host.log.lines.includes(notKept));
    await host.context.database.connection.executeAsync(new SqlQuery(WaitingSendsTests.allowUpdates));

    await host.engine.removeWaitingAsync(new WaitingMessageIdParams(queued.id));
    await host.until("the steered message", async () => await WaitingSendsTests.sentAsync(host, chat.id) === "First,Steered");
    release();
    await host.engine.waitForIdle();

    Assert.areEqual("Steered", steers.join());
    Assert.areEqual(JSON.stringify([notKept]), JSON.stringify(host.log.besidesSessions));
    Assert.areEqual(1, host.adapter.requests.length);
  }

  @TestMethod
  public async triesASteeredMessageItCantTakeOffOnceWhenSendsWereRefusedDuringAnAnswersCheckAndItsRetry(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const steers: string[] = [];
    host.adapter.questionPosts = [WaitingSendsTests.question()];
    const steerAsync = (steer: TurnSteer): Promise<boolean> => {
      steers.push(steer.text);
      return Promise.resolve(true);
    };
    const release = WaitingSendsTests.offerSteer(host, steerAsync);
    await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "First"));
    await host.until("the posted question", async () => (await host.approvals.listAsync(new ChatIdParams(chat.id))).length === 1);
    host.adapter.questionPosts = [];
    const [question] = await host.approvals.listAsync(new ChatIdParams(chat.id));
    Assert.isDefined(question);
    await WaitingSendsTests.refuseHandOverAsync(host);
    const connection = host.context.database.connection;
    const runInTransactionAsync = connection.runInTransactionAsync.bind(connection);
    const take = Promise.withResolvers<void>();
    let isTakeHeld = false;
    host.events.subscribe({
      onEvent: event => {
        if (event.name === EventName.WaitingMessagesChanged && !isTakeHeld)
          connection.runInTransactionAsync = async work => {
            const isTake = !isTakeHeld;
            isTakeHeld = true;
            ChangeSignal.notify();
            if (isTake)
              await take.promise;
            return await runInTransactionAsync(work);
          };
      }
    });
    await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.paramsAsync(host, chat.id, "Steered"), MessageDelivery.Steer));
    await host.until("the held take", () => isTakeHeld);
    const gates = [Promise.withResolvers<void>(), Promise.withResolvers<void>()];
    const findOpenReplyAsync = host.messages.findOpenReplyAsync.bind(host.messages);
    let checks = 0;
    host.messages.findOpenReplyAsync = async (chatId, transaction) => {
      if (Object.isUndefined(transaction)) {
        const gate = gates[checks];
        checks += 1;
        ChangeSignal.notify();
        await gate?.promise;
      }
      return await findOpenReplyAsync(chatId, transaction);
    };
    const notKept = Resources.formatSteeredMessageNotKept(chat.id, WaitingSendsTests.refusal);

    const deciding = host.engine.decideAsync(new ApprovalDecideParams(question.id, Resources.answerOptionId, [new QuestionAnswer("0", ["Web"], null)]));
    await host.until("the answer's held check", () => checks === 1);
    take.resolve();
    await host.until("the failed try", () => host.log.lines.includes(notKept));
    await new Promise(resolve => setImmediate(resolve));
    gates[0]?.resolve();
    await host.until("the retry's held check", () => checks === 2);
    host.adapter.lastListener?.onSteerable?.(steerAsync);
    gates[1]?.resolve();
    await deciding;
    await new Promise(resolve => setImmediate(resolve));

    Assert.areEqual(JSON.stringify([notKept]), JSON.stringify(host.log.lines));
    await connection.executeAsync(new SqlQuery(WaitingSendsTests.allowUpdates));
    release();
    await host.adapter.requested(3);
    await host.engine.waitForIdle();
    Assert.areEqual("", steers.join());
    Assert.areEqual("First,> Which platform?\n\nWeb,Steered", await WaitingSendsTests.sentAsync(host, chat.id));
  }

  @TestMethod
  public async sendsASteeredMessageAtTheReplysEndWhenNeitherTheMessageNorTheFailureCouldBeWritten(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const steers: string[] = [];
    const release = WaitingSendsTests.offerSteer(host, t => {
      steers.push(t.text);
      return Promise.resolve(true);
    });
    await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "First"));
    await host.adapter.requested(1);
    await WaitingSendsTests.refuseHandOverAsync(host);
    const write = host.log.write.bind(host.log);
    const thrown: string[] = [];
    host.log.write = line => {
      if (thrown.length === 0) {
        thrown.push(line);
        throw new Error("The log is full");
      }
      write(line);
    };

    await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.paramsAsync(host, chat.id, "Steered"), MessageDelivery.Steer));
    const stopped = Resources.formatChatSendingStopped(chat.id, "Error");
    await host.until("the failed log", () => host.log.lines.includes(stopped));
    await host.context.database.connection.executeAsync(new SqlQuery(WaitingSendsTests.allowUpdates));
    release();
    await host.adapter.requested(2);
    await host.engine.waitForIdle();

    Assert.areEqual(Resources.formatSteeredMessageNotKept(chat.id, WaitingSendsTests.refusal), thrown.join("|"));
    Assert.areEqual(JSON.stringify([stopped]), JSON.stringify(host.log.besidesSessions));
    Assert.areEqual("", steers.join());
    Assert.areEqual("First,Steered", await WaitingSendsTests.sentAsync(host, chat.id));
  }

  @TestMethod
  public async showsAndSendsASteeredMessageWhoseTakingOffFailedAsItWasSaved(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const steers: string[] = [];
    const release = WaitingSendsTests.offerSteer(host, t => {
      steers.push(t.text);
      return Promise.resolve(true);
    });
    await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "First"));
    await host.adapter.requested(1);
    const connection = host.context.database.connection;
    const runInTransactionAsync = connection.runInTransactionAsync.bind(connection);
    let saved = 0;
    connection.runInTransactionAsync = async work => await runInTransactionAsync(async transaction => {
      const result = await work(transaction);
      if (result instanceof WaitingMessage && ++saved === 2)
        throw new Error("The disk is full");
      return result;
    });

    const added = await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.paramsAsync(host, chat.id, "Steered"), MessageDelivery.Steer));
    const notKept = Resources.formatSteeredMessageNotKept(chat.id, "Error");
    await host.until("the failed try", () => host.log.lines.includes(notKept));
    const waiting = (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages;
    release();
    await host.adapter.requested(2);
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([added.toJson()]), JSON.stringify(waiting.map(t => t.toJson())));
    Assert.areEqual("", steers.join());
    Assert.areEqual("First,Steered", await WaitingSendsTests.sentAsync(host, chat.id));
  }

  @TestMethod
  public async keepsAnAcceptedSteerThatCantBeStoredAsUncertainAndStoresItOnceWithoutSendingItAgain(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const steers: string[] = [];
    const release = WaitingSendsTests.offerSteer(host, t => {
      steers.push(t.text);
      return Promise.resolve(true);
    });
    const allowInserts = WaitingSendsTests.refuseInserts(host, "Accepted");
    const first = await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "First"));
    await host.adapter.requested(1);

    const accepted = await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.paramsAsync(host, chat.id, "Accepted"), MessageDelivery.Steer));
    await host.until("the failed store", () => host.log.lines.includes(Resources.formatSteeredMessageNotKept(chat.id, "Error")));
    await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.paramsAsync(host, chat.id, "Next"), MessageDelivery.Steer));
    await host.until("the second steer", async () => await WaitingSendsTests.sentAsync(host, chat.id) === "First,Next");
    const waiting = (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.map(t => `${t.id}|${t.failure ?? ""}`).join();
    allowInserts();
    release();
    await host.engine.waitForIdle();
    const stored = (await host.messages.listAsync(new MessageListParams(chat.id, null))).find(t => t.details[0]?.text === "Accepted");

    Assert.areEqual(`${accepted.id}|${Resources.steerUncertain}`, waiting);
    Assert.areEqual("Accepted,Next", steers.join());
    Assert.areEqual("First,Next,Accepted", await WaitingSendsTests.sentAsync(host, chat.id));
    Assert.areEqual(JSON.stringify({ [Resources.steeredIntoField]: first.replies[0]?.id }), JSON.stringify(stored?.details[0]?.payload ?? null));
    Assert.areEqual(0, (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.length);
    Assert.areEqual(1, host.adapter.requests.length);
  }

  @TestMethod
  public async refusesToChangeAnAcceptedSteerUntilItIsStoredSoARestartStillFindsItAndNeverSendsItByItself(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const release = WaitingSendsTests.offerSteer(host, () => Promise.resolve(true));
    WaitingSendsTests.refuseInserts(host, "Accepted");
    await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "First"));
    await host.adapter.requested(1);
    const accepted = await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.paramsAsync(host, chat.id, "Accepted"), MessageDelivery.Steer));
    await host.until("the failed store", () => host.log.lines.includes(Resources.formatSteeredMessageNotKept(chat.id, "Error")));

    const edited = new WaitingMessageEditParams(accepted.id, await WaitingSendsTests.paramsAsync(host, chat.id, "Edited"));
    const id = new WaitingMessageIdParams(accepted.id);
    const refusals = [await Assert.throwsAsync(() => host.engine.editWaitingAsync(edited), ServiceException),
      await Assert.throwsAsync(() => host.engine.sendWaitingNowAsync(id), ServiceException), await Assert.throwsAsync(() => host.engine.removeWaitingAsync(id), ServiceException)];
    release();
    await host.engine.waitForIdle();
    const kept = await host.context.database.connection.queryAsync(new SqlQuery("SELECT json FROM waitingMessages"));
    await using restarted = await CoreHost.createAsync();
    const again = await restarted.createChatAsync();
    const found = accepted.withFailure(Resources.steerUncertain);
    await restarted.context.database.connection.executeAsync(new SqlQuery("INSERT INTO waitingMessages (id, chatId, json, updatedAt) VALUES (?, ?, ?, 't')",
      [accepted.id, again.id, (kept[0]?.readString("json") ?? "").replaceAll(chat.id, again.id)]));
    await restarted.engine.reconcileAsync();
    await restarted.engine.waitForIdle();
    const listed = (await restarted.engine.listWaitingAsync(new ChatIdParams(again.id))).messages.map(t => `${t.message.text}|${t.failure ?? ""}`).join();

    Assert.areEqual(new Array(3).fill(`${ErrorCode.Conflict}|${Resources.steerNotStored}`).join(), refusals.map(t => `${t.info.name}|${t.message}`).join());
    Assert.areEqual(JSON.stringify([JSON.stringify(found.toJson())]), JSON.stringify(kept.map(t => t.readString("json"))));
    Assert.areEqual(`Accepted|${Resources.steerUncertain}`, listed);
    Assert.areEqual(0, restarted.adapter.requests.length);
    Assert.areEqual(1, host.adapter.requests.length);
  }

  @TestMethod
  public async storesAnAcceptedSteerAtThePersonsEditOnceItCanAndRefusesTheEdit(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const release = WaitingSendsTests.offerSteer(host, () => Promise.resolve(true));
    const allowInserts = WaitingSendsTests.refuseInserts(host, "Accepted");
    await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "First"));
    await host.adapter.requested(1);
    const accepted = await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.paramsAsync(host, chat.id, "Accepted"), MessageDelivery.Steer));
    await host.until("the failed store", () => host.log.lines.includes(Resources.formatSteeredMessageNotKept(chat.id, "Error")));

    allowInserts();
    const params = await WaitingSendsTests.paramsAsync(host, chat.id, "Edited");
    const refused = await Assert.throwsAsync(() => host.engine.editWaitingAsync(new WaitingMessageEditParams(accepted.id, params)), ServiceException);
    release();
    await host.engine.waitForIdle();

    Assert.areEqual(ErrorCode.NotFound, refused.info.name);
    Assert.areEqual("First,Accepted", await WaitingSendsTests.sentAsync(host, chat.id));
    Assert.areEqual(0, (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.length);
    Assert.areEqual(1, host.adapter.requests.length);
  }

  @TestMethod
  public async handsARefusedSteerOverAgainOnlyOnceItsFirstAnswerIsStoredAndSendsOnlyTheEditedOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const steers: string[] = [];
    const release = WaitingSendsTests.offerSteer(host, t => {
      steers.push(t.text);
      return Promise.resolve(false);
    });
    await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "First"));
    await host.adapter.requested(1);
    await WaitingSendsTests.refuseUpdatesAsync(host, MessageDelivery.Queue);
    const added = await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.paramsAsync(host, chat.id, "Refused"), MessageDelivery.Steer));
    await host.until("the failed return", () => host.log.lines.includes(Resources.formatSteeredMessageNotKept(chat.id, WaitingSendsTests.refusal)));

    const edited = new WaitingMessageEditParams(added.id, await WaitingSendsTests.paramsAsync(host, chat.id, "Edited"));
    const refused = await Assert.throwsAsync(() => host.engine.editWaitingAsync(edited), ServiceException);
    await host.context.database.connection.executeAsync(new SqlQuery(WaitingSendsTests.allowUpdates));
    const saved = await host.engine.editWaitingAsync(edited);
    release();
    await host.adapter.requested(2);
    await host.engine.waitForIdle();

    Assert.areEqual(ErrorCode.Conflict, refused.info.name);
    Assert.areEqual(`Edited|${MessageDelivery.Queue}|`, `${saved.message.text}|${saved.delivery}|${saved.failure ?? ""}`);
    Assert.areEqual("Refused", steers.join());
    Assert.areEqual("First,Edited", await WaitingSendsTests.sentAsync(host, chat.id));
    Assert.areEqual(0, (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.length);
  }

  @TestMethod
  public async keepsARefusedSteerThatCantBeQueuedAgainAndSendsItOnceItCan(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const steers: string[] = [];
    const release = WaitingSendsTests.offerSteer(host, t => {
      steers.push(t.text);
      return Promise.resolve(false);
    });
    await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "First"));
    await host.adapter.requested(1);
    const prepared = host.engine.prepareAttachment(new AttachmentInput("a.txt", "text/plain", "YQ==", null));
    await WaitingSendsTests.refuseUpdatesAsync(host, MessageDelivery.Queue);

    const added = await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.withFileAsync(host, chat.id, "Refused", prepared),
      MessageDelivery.Steer));
    await host.until("the failed return", () => host.log.lines.includes(Resources.formatSteeredMessageNotKept(chat.id, WaitingSendsTests.refusal)));
    const waiting = (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.map(t => `${t.id}|${t.failure ?? ""}`).join();
    await host.context.database.connection.executeAsync(new SqlQuery(WaitingSendsTests.allowUpdates));
    release();
    await host.adapter.requested(2);
    await host.engine.waitForIdle();
    const sent = (await host.messages.listAsync(new MessageListParams(chat.id, null))).find(t => t.details[0]?.text === "Refused");

    Assert.areEqual(`${added.id}|${Resources.steerUncertain}`, waiting);
    Assert.areEqual(1, steers.length);
    Assert.areEqual("First,Refused", await WaitingSendsTests.sentAsync(host, chat.id));
    Assert.isTrue(existsSync(sent?.attachments[0]?.path ?? ""));
    Assert.areEqual(0, (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.length);
  }

  @TestMethod
  public async sendsNothingForARefusedSteerThePersonRemovesOnceItCanBeQueuedAgain(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const release = WaitingSendsTests.offerSteer(host, () => Promise.resolve(false));
    await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "First"));
    await host.adapter.requested(1);
    await WaitingSendsTests.refuseUpdatesAsync(host, MessageDelivery.Queue);
    const added = await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.paramsAsync(host, chat.id, "Refused"), MessageDelivery.Steer));
    await host.until("the failed return", () => host.log.lines.includes(Resources.formatSteeredMessageNotKept(chat.id, WaitingSendsTests.refusal)));

    await host.context.database.connection.executeAsync(new SqlQuery(WaitingSendsTests.allowUpdates));
    await host.engine.removeWaitingAsync(new WaitingMessageIdParams(added.id));
    release();
    await host.engine.waitForIdle();

    Assert.areEqual("First", await WaitingSendsTests.sentAsync(host, chat.id));
    Assert.areEqual(0, (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.length);
    Assert.areEqual(1, host.adapter.requests.length);
  }

  @TestMethod
  public async keepsASteerInTheDatabaseAsUncertainWhileItIsHandedOverAndShowsThePersonTheMessageItCantChange(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const answer = Promise.withResolvers<boolean>();
    const steers: string[] = [];
    const release = WaitingSendsTests.offerSteer(host, t => {
      steers.push(t.text);
      return answer.promise;
    });
    await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "First"));
    await host.adapter.requested(1);

    const added = await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.paramsAsync(host, chat.id, "Steered"), MessageDelivery.Steer));
    await host.until("the steer in flight", () => steers.length === 1);
    const shown = WaitingSendsTests.lastGoing(host);
    const kept = await host.context.database.connection.queryAsync(new SqlQuery("SELECT json FROM waitingMessages WHERE id = ?", [added.id]));
    const listed = (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages;
    const edited = new WaitingMessageEditParams(added.id, await WaitingSendsTests.paramsAsync(host, chat.id, "Edited"));
    const id = new WaitingMessageIdParams(added.id);
    const refusals = [await Assert.throwsAsync(() => host.engine.editWaitingAsync(edited), ServiceException),
      await Assert.throwsAsync(() => host.engine.sendWaitingNowAsync(id), ServiceException),
      await Assert.throwsAsync(() => host.engine.removeWaitingAsync(id), ServiceException)];
    answer.resolve(true);
    await host.until("the steered message", async () => await WaitingSendsTests.sentAsync(host, chat.id) === "First,Steered");
    release();
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([JSON.stringify(added.withFailure(Resources.steerUncertain).toJson())]), JSON.stringify(kept.map(t => t.readString("json"))));
    Assert.areEqual(JSON.stringify([added.withGoing().toJson()]), JSON.stringify(listed.map(t => t.toJson())));
    Assert.areEqual("true", shown);
    Assert.areEqual(JSON.stringify(new Array(3).fill([added.id, ProtocolResources.messageSentRefusal])), JSON.stringify(refusals.map(t => t.info.arguments)));
    Assert.areEqual(new Array(3).fill(`${ErrorCode.Conflict}|${Resources.waitingMessageGoing}`).join(), refusals.map(t => `${t.info.name}|${t.message}`).join());
    Assert.areEqual(0, (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.length);
    Assert.areEqual(1, host.adapter.requests.length);
  }

  @TestMethod
  public async tellsEveryWindowThatASteerIsBeingSentAndOffersItAgainOnceTheReplyRefusesIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const answer = Promise.withResolvers<boolean>();
    const during: string[] = [];
    const release = WaitingSendsTests.offerSteer(host, () => {
      during.push(WaitingSendsTests.lastGoing(host));
      return answer.promise;
    });
    await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "First"));
    await host.adapter.requested(1);
    const added = await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.paramsAsync(host, chat.id, "Steered"),
      MessageDelivery.Steer));
    await host.until("the steer in flight", () => during.length === 1);

    answer.resolve(false);
    await host.until("the refused steer", () => WaitingSendsTests.lastGoing(host) === "false");
    const edited = await host.engine.editWaitingAsync(new WaitingMessageEditParams(added.id, await WaitingSendsTests.paramsAsync(host, chat.id, "Edited")));
    release();
    await host.engine.waitForIdle();

    Assert.areEqual("true", during.join());
    Assert.areEqual("Edited", edited.message.text);
    Assert.areEqual("First,Edited", await WaitingSendsTests.sentAsync(host, chat.id));
  }

  @TestMethod
  public async keepsASteerAStopCutOffForThePersonAndNeverSendsItByItself(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const cut = new WaitingMessage("waiting-cut", MessageDelivery.Steer, await WaitingSendsTests.paramsAsync(host, chat.id, "Cut off"), "2026-11-03T00:00:00.000Z",
      Resources.steerUncertain);
    await host.context.database.connection.executeAsync(new SqlQuery("INSERT INTO waitingMessages (id, chatId, json, updatedAt) VALUES (?, ?, ?, 't')",
      [cut.id, chat.id, JSON.stringify(cut.toJson())]));

    await host.engine.reconcileAsync();
    await host.engine.waitForIdle();
    const requests = host.adapter.requests.length;
    const waiting = (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.map(t => `${t.id}|${t.failure ?? ""}`).join();
    await host.engine.sendWaitingNowAsync(new WaitingMessageIdParams(cut.id));
    await host.adapter.requested(1);
    await host.engine.waitForIdle();

    Assert.areEqual(0, requests);
    Assert.areEqual(`${cut.id}|${Resources.steerUncertain}`, waiting);
    Assert.areEqual("Cut off", await WaitingSendsTests.sentAsync(host, chat.id));
  }

  @TestMethod
  public async storesNothingForASteerAcceptedAfterItsChatWasDeleted(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const answer = Promise.withResolvers<boolean>();
    const steers: TurnSteer[] = [];
    const release = WaitingSendsTests.offerSteer(host, t => {
      steers.push(t);
      return answer.promise;
    });
    await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "First"));
    await host.adapter.requested(1);
    const prepared = host.engine.prepareAttachment(new AttachmentInput("a.txt", "text/plain", "YQ==", null));
    await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.withFileAsync(host, chat.id, "Steered", prepared), MessageDelivery.Steer));
    await host.until("the steer in flight", () => steers.length === 1);
    release();
    await host.until("the reply's end", () => host.engine.activeRunCount === 0);
    const copied = steers[0]?.attachments[0]?.path ?? "";
    const before = existsSync(copied);

    await host.chats.deleteAsync(new ChatIdParams(chat.id));
    answer.resolve(true);
    await host.engine.waitForIdle();
    const [left] = await host.context.database.connection.queryAsync(new SqlQuery("SELECT (SELECT COUNT(*) FROM messages) + (SELECT COUNT(*) FROM waitingMessages) AS total"));

    Assert.areEqual(0, left?.readInteger("total"));
    Assert.isTrue(before);
    Assert.isFalse(existsSync(copied));
  }

  @TestMethod
  @TestData("add", "First,Kept,Next")
  @TestData("reply", "First,Next,Kept")
  @TestData("send", "First,Kept")
  @TestData("edit", "First,Changed")
  @TestData("remove", "First")
  @TestData("wait", "First,Kept")
  public async triesAQueuedMessageOnceUntilTheChatChangesOrTheDiskWorksWhenNeitherItsSendNorItsFailureCanBeStored(way: string, sent: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await using tries = await WaitingSendsTests.blockAsync(host, [chat], ["Kept"]);
    Assert.areEqual(1, tries.count);
    const [added] = (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages;
    Assert.isDefined(added);
    await tries.endAsync();
    if (way === "add")
      await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.paramsAsync(host, chat.id, "Next"), MessageDelivery.Queue));
    if (way === "reply")
      await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "Next"));
    if (way === "send")
      await host.engine.sendWaitingNowAsync(new WaitingMessageIdParams(added.id));
    if (way === "edit")
      await host.engine.editWaitingAsync(new WaitingMessageEditParams(added.id, await WaitingSendsTests.paramsAsync(host, chat.id, "Changed")));
    if (way === "remove")
      await host.engine.removeWaitingAsync(new WaitingMessageIdParams(added.id));
    if (way === "reply")
      await host.adapter.requested(2);
    host.timer.advance(Resources.sendUndoPause);
    await host.adapter.requested(sent.split(",").length);
    await host.engine.waitForIdle();

    Assert.areEqual("Kept null", `${added.message.text} ${added.failure}`);
    Assert.areEqual(0, (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.length);
    Assert.areEqual(sent, await WaitingSendsTests.sentAsync(host, chat.id));
  }

  @TestMethod
  public async sendsEveryChatsWaitingMessagesInTheirOrderByItselfOnceTheDiskWorksAgain(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chats = [await host.createChatAsync(), await host.createChatAsync()];
    const [one, two] = chats;
    Assert.isDefined(one);
    Assert.isDefined(two);
    await using tries = await WaitingSendsTests.blockAsync(host, chats, ["Second", "Third"]);
    Assert.areEqual(2, tries.count);

    const again = host.timer.delayed;
    host.timer.advance(Resources.sendUndoPause);
    await BoundedWait.endAsync(again);
    await host.engine.waitForIdle();
    Assert.areEqual(2, tries.count);
    const shown = (await host.engine.listWaitingAsync(new ChatIdParams(one.id))).messages;
    await tries.endAsync();
    host.timer.advance(Resources.sendUndoPause);
    await host.adapter.requested(6);
    await host.engine.waitForIdle();

    Assert.areEqual("Second null,Third null", shown.map(t => `${t.message.text} ${t.failure}`).join());
    Assert.areEqual("First,Second,Third", await WaitingSendsTests.sentAsync(host, one.id));
    Assert.areEqual("First,Second,Third", await WaitingSendsTests.sentAsync(host, two.id));
    Assert.areEqual(0, host.timer.pendingWithin(Resources.sendUndoPause));
  }

  @TestMethod
  @TestData("errcode", 13)
  @TestData("errcode", 778)
  @TestData("code", "ENOSPC")
  public async keepsAQueuedMessageWaitingWhenOnlyItsSendIsTooBigForTheDiskAndSendsItByItselfOnceTheDiskWorks(field: string, code: number | string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const release = WaitingSendsTests.holdFirst(host);
    await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "First"));
    await host.adapter.requested(1);
    for (const text of ["Second", "Third"])
      await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.paramsAsync(host, chat.id, text), MessageDelivery.Queue));
    const refusal = Object.assign(new Error("The disk is full"), { [field]: code });
    const insertAsync = host.messages.insertAsync.bind(host.messages);
    let isFull = true;
    let tries = 0;
    host.messages.insertAsync = async (message, transaction) => {
      if (isFull) {
        tries += 1;
        throw refusal;
      }
      await insertAsync(message, transaction);
    };

    release();
    await host.engine.waitForIdle();
    const first = tries;
    host.timer.advance(Resources.sendUndoPause);
    await host.until("the next try", () => tries > first);
    await host.engine.waitForIdle();
    const second = tries;
    const shown = (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages;
    isFull = false;
    host.timer.advance(Resources.sendUndoPause);
    await host.adapter.requested(3);
    await host.engine.waitForIdle();

    Assert.areEqual(first + 1, second);
    Assert.areEqual("Second null,Third null", shown.map(t => `${t.message.text} ${t.failure}`).join());
    Assert.areEqual("First,Second,Third", await WaitingSendsTests.sentAsync(host, chat.id));
    Assert.areEqual(1, host.log.lines.filter(t => t === Resources.formatWaitingMessageNotSent(chat.id, Resources.formatFailureKind(refusal))).length);
    Assert.areEqual(0, host.timer.pendingWithin(Resources.sendUndoPause));
  }

  @TestMethod
  public async stillSendsAMessageThatWaitsForTheDiskWhenAnotherOneAddedMeanwhileCantBeFreed(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await using tries = await WaitingSendsTests.blockAsync(host, [chat], ["Kept"]);
    const added = await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.paramsAsync(host, chat.id, "Next"),
      MessageDelivery.Queue));

    await tries.endAsync();
    host.timer.advance(Resources.sendUndoPause);
    await host.adapter.requested(2);
    await host.engine.waitForIdle();
    const left = (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages;

    Assert.areEqual("First,Kept", await WaitingSendsTests.sentAsync(host, chat.id));
    Assert.areEqual(`${added.id} ${Resources.waitingMessageNotSent}`, left.map(t => `${t.id} ${t.failure}`).join());
    Assert.areEqual(Resources.waitingMessageNotSent, added.failure);
  }

  @TestMethod
  @TestData("add", "First,Kept,Next")
  @TestData("send", "First,Kept")
  @TestData("edit", "First,Changed")
  @TestData("remove", "First,Last")
  public async triesAWaitingMessageAgainAtAChangeOfTheQueueThoughTheQueueCantBeShown(way: string, sent: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await using tries = await WaitingSendsTests.blockAsync(host, [chat], way === "remove" ? ["Kept", "Last"] : ["Kept"]);
    const kept = Listed.at((await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages, 0);
    await tries.endAsync();
    const publish = host.events.publish.bind(host.events);
    let refused = 0;
    host.events.publish = event => {
      if (event.name === EventName.WaitingMessagesChanged && refused === 0) {
        refused += 1;
        throw new Error("The list can't be shown");
      }
      publish(event);
    };

    if (way === "add")
      await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.paramsAsync(host, chat.id, "Next"), MessageDelivery.Queue));
    if (way === "send")
      await host.engine.sendWaitingNowAsync(new WaitingMessageIdParams(kept.id));
    if (way === "edit")
      await host.engine.editWaitingAsync(new WaitingMessageEditParams(kept.id, await WaitingSendsTests.paramsAsync(host, chat.id, "Changed")));
    if (way === "remove")
      await host.engine.removeWaitingAsync(new WaitingMessageIdParams(kept.id));
    await host.adapter.requested(sent.split(",").length);
    await host.engine.waitForIdle();

    Assert.areEqual(1, refused);
    Assert.areEqual(sent, await WaitingSendsTests.sentAsync(host, chat.id));
  }

  @TestMethod
  public async waitsForTheDiskOnceMoreWhenTheChatCantBeReadAsItsMessageGoesOut(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await using tries = await WaitingSendsTests.blockAsync(host, [chat], ["Second"]);
    await tries.endAsync();
    const findOpenReplyAsync = host.messages.findOpenReplyAsync.bind(host.messages);
    host.messages.findOpenReplyAsync = () => {
      host.messages.findOpenReplyAsync = findOpenReplyAsync;
      return Promise.reject(new Error("The chat can't be read"));
    };

    host.timer.advance(Resources.sendUndoPause);
    await host.until("the logged failure", () => host.log.lines.includes(Resources.formatChatSendingStopped(chat.id, "Error")));
    await host.engine.waitForIdle();
    const requests = host.adapter.requests.length;
    host.timer.advance(Resources.sendUndoPause);
    await host.adapter.requested(2);
    await host.engine.waitForIdle();

    Assert.areEqual(1, requests);
    Assert.areEqual("First,Second", await WaitingSendsTests.sentAsync(host, chat.id));
  }

  @TestMethod
  @TestData("delete")
  @TestData("close")
  public async sendsNoMessageThatWaitedForTheDiskOnceItsChatIsDeletedOrTeamRunCloses(way: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await using tries = await WaitingSendsTests.blockAsync(host, [chat], ["Second"]);
    Assert.areEqual(1, tries.count);

    if (way === "close")
      await BoundedWait.endAsync(host.engine.shutdown());
    await tries.endAsync();
    if (way === "delete")
      await host.chats.deleteAsync(new ChatIdParams(chat.id));
    host.timer.advance(Resources.sendUndoPause);
    await new Promise(resolve => setImmediate(resolve));
    await host.context.database.connection.runInTransactionAsync(() => Promise.resolve());
    await host.engine.waitForIdle();

    Assert.areEqual(1, host.adapter.requests.length);
    Assert.areEqual(0, host.timer.pendingWithin(Resources.sendUndoPause));
  }

  @TestMethod
  public async keepsAQueuedMessageInTheDatabaseUntilItIsStoredInTheChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const held: number[] = [];
    const insertAsync = host.messages.insertAsync.bind(host.messages);
    host.messages.insertAsync = async (message, transaction) => {
      const [waiting] = await (transaction ?? host.context.database.connection).queryAsync(new SqlQuery("SELECT COUNT(*) AS total FROM waitingMessages"));
      held.push(waiting?.readInteger("total") ?? -1);
      await insertAsync(message, transaction);
    };

    await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.paramsAsync(host, chat.id, "Queued"), MessageDelivery.Queue));
    await host.adapter.requested(1);
    await host.engine.waitForIdle();

    Assert.areEqual("1,1", held.join());
    Assert.areEqual("Queued", await WaitingSendsTests.sentAsync(host, chat.id));
    Assert.areEqual(0, (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.length);
  }

  @TestMethod
  public async queuesAPersonsMessagesWhileAReplyRunsAndSendsThemInOrderOnceItEnds(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const release = WaitingSendsTests.holdFirst(host);
    await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "First"));
    await host.adapter.requested(1);

    const second = await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.paramsAsync(host, chat.id, "Second"), MessageDelivery.Queue));
    const third = await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.paramsAsync(host, chat.id, "Third"), MessageDelivery.Steer));
    const waiting = await host.engine.listWaitingAsync(new ChatIdParams(chat.id));
    release();
    await host.adapter.requested(3);
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([second.id, third.id]), JSON.stringify(waiting.messages.map(t => t.id)));
    Assert.areEqual("Queue|Steer|null", [second.delivery, third.delivery, String(second.failure)].join("|"));
    Assert.areEqual("First,Second,Third", await WaitingSendsTests.sentAsync(host, chat.id));
    Assert.isTrue(host.adapter.requests[1]?.prompt.includes("Second") === true && host.adapter.requests[2]?.prompt.includes("Third") === true,
      String(host.adapter.requests[2]?.prompt));
    Assert.areEqual(0, (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.length);
    Assert.areEqual(4, host.listener.count(EventName.WaitingMessagesChanged));
  }

  @TestMethod
  public async queuesASendThatMeetsAReplyStartedJustBeforeItWasSavedInItsPlaceWithItsFilesAndSendsItOnce(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const release = WaitingSendsTests.holdFirst(host);
    const prepared = host.engine.prepareAttachment(new AttachmentInput("a.txt", "text/plain", "YQ==", null));
    const met = await WaitingSendsTests.withFileAsync(host, chat.id, "> Quoted\n\nMet", prepared);
    WaitingSendsTests.startAtCheck(host, 1, async () => {
      await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "Other"));
      await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.paramsAsync(host, chat.id, "Earlier"), MessageDelivery.Queue));
    });

    const outcome = await host.engine.sendOrQueueAsync(met);
    await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.paramsAsync(host, chat.id, "Later"), MessageDelivery.Queue));
    const waiting = (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages;
    const before = await WaitingSendsTests.sentAsync(host, chat.id);
    release();
    await host.adapter.requested(4);
    await host.engine.waitForIdle();
    const sent = (await host.messages.listAsync(new MessageListParams(chat.id, null))).filter(t => t.author === MessageAuthor.User);

    Assert.isNull(outcome.result);
    Assert.areEqual(`Queue ${chat.id} null`, `${outcome.waiting?.delivery} ${outcome.waiting?.chatId} ${outcome.waiting?.failure}`);
    Assert.areEqual(outcome.waiting?.id, waiting[1]?.id);
    Assert.areEqual("Earlier|> Quoted\n\nMet|Later", waiting.map(t => t.message.text).join("|"));
    Assert.areEqual("Other", before);
    Assert.areEqual("Other|Earlier|> Quoted\n\nMet|Later", sent.map(t => t.details[0]?.text).join("|"));
    Assert.areEqual("0,0,1,0", sent.map(t => t.attachments.length).join());
    Assert.areEqual(4, host.adapter.requests.length);
  }

  @TestMethod
  public async sendsAMessageBeforeAReplyStartsAndQueuesTheNextOneThatMeetsIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const release = WaitingSendsTests.holdFirst(host);

    const first = await host.engine.sendOrQueueAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "First"));
    const second = await host.engine.sendOrQueueAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "Second"), undefined, true);
    release();
    await host.adapter.requested(1);
    await host.until("the second message", async () => await WaitingSendsTests.sentAsync(host, chat.id) === "First,Second");
    for (const reply of (await host.messages.listAsync(new MessageListParams(chat.id, null))).slice(-1))
      await host.engine.cancelAsync(new MessageIdParams(reply.id));
    await host.engine.waitForIdle();

    Assert.areEqual("First null", `${first.result?.sent.details[0]?.text} ${String(first.waiting)}`);
    Assert.areEqual("null Second true", `${String(second.result)} ${second.waiting?.message.text} ${second.waiting?.fromOutside}`);
  }

  @TestMethod
  public async sendsAMessageOnceWhenTheReplyItMetEndsBeforeItIsQueued(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const release = WaitingSendsTests.holdFirst(host);
    await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "Other"));
    const addWaitingAsync = host.engine.addWaitingAsync.bind(host.engine);
    host.engine.addWaitingAsync = async (params, fromOutside, signal) => {
      release();
      await host.engine.waitForIdle();
      return addWaitingAsync(params, fromOutside, signal);
    };

    const outcome = await host.engine.sendOrQueueAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "Met"));
    await host.adapter.requested(2);
    await host.engine.waitForIdle();

    Assert.areEqual("Met", outcome.waiting?.message.text);
    Assert.areEqual("Other,Met", await WaitingSendsTests.sentAsync(host, chat.id));
    Assert.areEqual(2, host.adapter.requests.length);
    Assert.areEqual(0, (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.length);
  }

  @TestMethod
  public async queuesNothingForAMessageThePersonTookBackAsItMetAReplyAndRefusesOneThatCantBeSentAtAll(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const release = WaitingSendsTests.holdFirst(host);
    const stop = new AbortController();
    const params = await WaitingSendsTests.paramsAsync(host, chat.id, "Met");
    await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "Other"));
    const addWaitingAsync = host.engine.addWaitingAsync.bind(host.engine);
    host.engine.addWaitingAsync = (added, fromOutside, signal) => {
      stop.abort();
      return addWaitingAsync(added, fromOutside, signal);
    };

    const takenBack = await Assert.throwsAsync(() => host.engine.sendOrQueueAsync(params, stop.signal), ServiceException);
    const missing = await Assert.throwsAsync(
      async () => host.engine.sendOrQueueAsync(await WaitingSendsTests.paramsAsync(host, "missing", "Met")), ServiceException);
    release();
    await host.engine.waitForIdle();

    Assert.areEqual(Resources.messageTakenBack, takenBack.message);
    Assert.areEqual(Resources.chatNotFound, missing.message);
    Assert.areEqual("Other", await WaitingSendsTests.sentAsync(host, chat.id));
    Assert.areEqual(0, (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.length);
  }

  @TestMethod
  public async refusesATeammatesSendThatMeetsAReplyStillBeingStartedNamingTheChatByItsTitle(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const [chat, target] = [await host.createChatAsync(), await host.createChatAsync()];
    const release = WaitingSendsTests.holdFirst(host);
    const sent = await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "First"));
    await host.adapter.requested(1);
    const token = SenderEnvironment.read(host.adapter.requests[0]?.environment ?? {});
    const findOpenReplyAsync = host.messages.findOpenReplyAsync.bind(host.messages);
    host.messages.findOpenReplyAsync = async (chatId, transaction) => chatId === target.id ? sent.replies[0] ?? null : findOpenReplyAsync(chatId, transaction);

    const refused = await Assert.throwsAsync(() => host.engine.sendOrQueueAsync(new MessageSendParams(target.id, "Hello", null, null, [], [], null, token)),
      ServiceException);
    release();
    await host.engine.waitForIdle();

    Assert.areEqual(Resources.formatReplyInProgress(target.title), refused.message);
    Assert.areEqual(target.id, refused.info.arguments.join());
    Assert.areEqual(0, (await host.engine.listWaitingAsync(new ChatIdParams(target.id))).messages.length);
  }

  @TestMethod
  public async keepsAQueuedMessageWaitingWithoutAFailureWhenAReplyStartsAsItIsSentAndSendsItOnceThatEnds(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const release = WaitingSendsTests.holdFirst(host);
    WaitingSendsTests.startAtCheck(host, 2, async () => {
      await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "Other"));
    });

    const params = await WaitingSendsTests.paramsAsync(host, chat.id, "Queued");
    const queued = await host.engine.addWaitingAsync(new WaitingMessageAddParams(params, MessageDelivery.Queue));
    await host.adapter.requested(1);
    await host.until("the message to wait again", async () => (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.length === 1
      && await WaitingSendsTests.sentAsync(host, chat.id) === "Other");
    release();
    await host.adapter.requested(2);
    await host.engine.waitForIdle();
    const shown = host.listener.events.filter(t => t.name === EventName.WaitingMessagesChanged)
      .flatMap(t => WaitingMessagesPayload.fromJson(t.payload).messages);

    Assert.areEqual("Other,Queued", await WaitingSendsTests.sentAsync(host, chat.id));
    Assert.areEqual(2, host.adapter.requests.length);
    Assert.isTrue(shown.length > 0 && shown.every(t => t.id === queued.id && Object.isNull(t.failure)), JSON.stringify(shown.map(t => t.failure)));
    Assert.areEqual(0, host.log.besidesSessions.filter(t => t.includes(chat.id)).length, host.log.besidesSessions.join("\n"));
  }

  @TestMethod
  public async sendsAnAnswerThatMeetsAReplyStartedAsItIsSentOnceThatEnds(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.questionPosts = [WaitingSendsTests.question()];
    await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "Ask me"));
    await host.engine.waitForIdle();
    host.adapter.questionPosts = [];
    const gate = Promise.withResolvers<void>();
    host.adapter.holdTurn = () => host.adapter.requests.length === 2 ? gate.promise : Promise.resolve();
    const [question] = await host.approvals.listAsync(new ChatIdParams(chat.id));
    Assert.isDefined(question);
    WaitingSendsTests.startAtCheck(host, 2, async () => {
      await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "Other"));
    });

    await host.engine.decideAsync(new ApprovalDecideParams(question.id, Resources.answerOptionId, [new QuestionAnswer("0", ["Web"], null)]));
    await host.adapter.requested(2);
    gate.resolve();
    await host.adapter.requested(3);
    await host.engine.waitForIdle();

    Assert.areEqual("Ask me,Other,> Which platform?\n\nWeb", await WaitingSendsTests.sentAsync(host, chat.id));
    Assert.areEqual(3, host.adapter.requests.length);
    Assert.areEqual(0, host.log.lines.filter(t => t === Resources.formatQuestionReplyNotSent(chat.id, "ServiceException")).length, host.log.lines.join("\n"));
  }

  @TestMethod
  public async sendsEachWaitingAnswerOnceInOrderWhenTheReplyTheFirstMetEndsBeforeItsRefusalIsHandled(): Promise<void> {
    for (const given of [["Web", "Phone"], ["Web", "Phone", "Desk"]]) {
      await using host = await CoreHost.createAsync();
      const chat = await host.createChatAsync();
      host.adapter.questionPosts = given.map(t => new QuestionAsk(t, "request_user_input_async",
        [new ApprovalQuestion("0", "", "Which platform?", [new QuestionOption(t, "")], false, true, false)]));
      const first = Promise.withResolvers<void>();
      const other = Promise.withResolvers<void>();
      host.adapter.holdTurn = () => [first.promise, other.promise][host.adapter.requests.length - 1] ?? Promise.resolve();
      await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "Ask me"));
      await host.until("the posted questions", async () => (await host.approvals.listAsync(new ChatIdParams(chat.id))).length === given.length);
      host.adapter.questionPosts = [];
      const labels: string[] = [];
      for (const question of await host.approvals.listAsync(new ChatIdParams(chat.id))) {
        const chosen = question.questions.flatMap(t => t.options.map(u => u.label));
        await host.engine.decideAsync(new ApprovalDecideParams(question.id, Resources.answerOptionId, [new QuestionAnswer("0", chosen, null)]));
        labels.push(...chosen);
      }
      WaitingSendsTests.meetReplyAtCheck(host, 2, async () => {
        await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "Other"));
      }, async () => {
        other.resolve();
        await host.until("the other reply's end", () => host.engine.activeRunCount === 0);
      });

      first.resolve();
      await host.runsEndAsync();

      Assert.areEqual(["Ask me", "Other", ...labels.map(t => `> Which platform?\n\n${t}`)].join(), await WaitingSendsTests.sentAsync(host, chat.id));
      Assert.areEqual(given.length + 2, host.adapter.requests.length);
      Assert.areEqual(0, host.log.besidesSessions.filter(t => t.includes(chat.id)).length, host.log.besidesSessions.join("\n"));
    }
  }

  @TestMethod
  public async logsAWaitingListItCantReadAfterTakingAMessageOffAndStillSendsTheMessage(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const release = WaitingSendsTests.holdFirst(host);
    await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "First"));
    await host.adapter.requested(1);
    await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.paramsAsync(host, chat.id, "Queued"), MessageDelivery.Queue));
    const failure = new Error("The database is busy.");
    const notSent = Resources.formatWaitingMessageNotSent(chat.id, Resources.formatFailureKind(failure));
    const failed: string[] = [];
    const connection = host.context.database.connection;
    const runInTransactionAsync = connection.runInTransactionAsync.bind(connection);
    const queryAsync = connection.queryAsync.bind(connection);
    let transactions = 0;
    connection.runInTransactionAsync = async work => {
      transactions += 1;
      try {
        return await runInTransactionAsync(work);
      }
      finally {
        transactions -= 1;
      }
    };
    connection.queryAsync = query => {
      if (transactions === 0 && failed.length === 0 && query.text.includes("FROM waitingMessages WHERE chatId")) {
        failed.push(chat.id);
        return Promise.reject(failure);
      }
      return queryAsync(query);
    };
    const shown = host.listener.count(EventName.WaitingMessagesChanged);

    release();
    await host.until("the queued send or its failure", () => host.adapter.requests.length === 2 || host.log.lines.includes(notSent));
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([chat.id]), JSON.stringify(failed));
    Assert.isTrue(host.log.lines.includes(Resources.formatWaitingMessagesNotShown(chat.id, Resources.formatFailureKind(failure))), host.log.lines.join("\n"));
    Assert.areEqual("First,Queued", await WaitingSendsTests.sentAsync(host, chat.id));
    Assert.areEqual(0, (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.length);
    Assert.areEqual(shown + 1, host.listener.count(EventName.WaitingMessagesChanged));
  }

  @TestMethod
  public async showsTheWaitingListAgainWhenTakingAMessageOffItFailsAtItsEnd(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const release = WaitingSendsTests.holdFirst(host);
    await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "First"));
    await host.adapter.requested(1);
    await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.paramsAsync(host, chat.id, "Queued"), MessageDelivery.Queue));
    const connection = host.context.database.connection;
    const runInTransactionAsync = connection.runInTransactionAsync.bind(connection);
    let failures = 0;
    connection.runInTransactionAsync = work => runInTransactionAsync(async transaction => {
      const result = await work(transaction);
      if (result instanceof WaitingMessage) {
        failures += 1;
        throw new Error("The database is busy.");
      }
      return result;
    });
    const shown = host.listener.count(EventName.WaitingMessagesChanged);

    release();
    await host.until("the message that couldn't be taken", () => failures > 0);
    await host.engine.waitForIdle();

    Assert.areEqual(shown + failures, host.listener.count(EventName.WaitingMessagesChanged));
    Assert.areEqual("Queued:false", (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.map(t => `${t.message.text}:${t.isGoing}`).join());
    Assert.areEqual(1, host.adapter.requests.length);
  }

  @TestMethod
  public async sendsATakenMessageOnceWhenNeitherTheWaitingListCouldBeShownNorThatLogged(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const release = WaitingSendsTests.holdFirst(host);
    await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "First"));
    await host.adapter.requested(1);
    await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.paramsAsync(host, chat.id, "Queued"), MessageDelivery.Queue));
    const notShown = Resources.formatWaitingMessagesNotShown(chat.id, "Error");
    const stopped = Resources.formatChatSendingStopped(chat.id, "Error");
    const publish = host.events.publish.bind(host.events);
    const write = host.log.write.bind(host.log);
    let refused = 0;
    host.events.publish = event => {
      if (event.name === EventName.WaitingMessagesChanged && refused === 0)
        throw new Error("The list can't be shown");
      publish(event);
    };
    host.log.write = line => {
      if (line === notShown && refused === 0) {
        refused += 1;
        throw new Error("The log is full");
      }
      write(line);
    };

    release();
    await host.until("the logged failure", () => host.log.lines.includes(stopped));
    await host.adapter.requested(2);
    await host.engine.waitForIdle();
    const waiting = (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages;
    await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.paramsAsync(host, chat.id, "Next"), MessageDelivery.Queue));
    await host.adapter.requested(3);
    await host.engine.waitForIdle();

    Assert.areEqual("1,0", [refused, waiting.length].join());
    Assert.areEqual("First,Queued,Next", await WaitingSendsTests.sentAsync(host, chat.id));
    Assert.areEqual(0, (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.length);
  }

  @TestMethod
  public async removesTheFilesOfAQueuedMessageWhoseSendFailsOnceTheChatHasItAndNeverSendsItAgain(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const release = WaitingSendsTests.holdFirst(host);
    await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "First"));
    await host.adapter.requested(1);
    const prepared = host.engine.prepareAttachment(new AttachmentInput("a.txt", "text/plain", "YQ==", null));
    await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.withFileAsync(host, chat.id, "Queued", prepared), MessageDelivery.Queue));
    const before = WaitingSendsTests.waitingFolders(host, chat.id).length;
    const notSent = Resources.formatWaitingMessageNotSent(chat.id, "Error");
    const publish = host.events.publish.bind(host.events);
    let refused = 0;
    host.events.publish = event => {
      if (event.name === EventName.MessageCreated && refused === 0) {
        refused += 1;
        throw new Error("The message can't be shown");
      }
      publish(event);
    };

    release();
    await host.until("the logged failure", () => host.log.lines.includes(notSent));
    await host.engine.waitForIdle();
    const after = WaitingSendsTests.waitingFolders(host, chat.id).length;
    await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.paramsAsync(host, chat.id, "Next"), MessageDelivery.Queue));
    await host.adapter.requested(2);
    await host.engine.waitForIdle();

    Assert.areEqual("1,0", [before, after].join());
    Assert.areEqual("First,Queued,Next", await WaitingSendsTests.sentAsync(host, chat.id));
    Assert.areEqual(0, (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.length);
  }

  @TestMethod
  public async logsAWaitingListItCantReadAfterTakingASteerOffAndStillSteersTheMessage(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const steers: string[] = [];
    const release = WaitingSendsTests.offerSteer(host, t => {
      steers.push(t.text);
      return Promise.resolve(true);
    });
    await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "First"));
    await host.adapter.requested(1);
    const failure = new Error("The database is busy.");
    const failed: string[] = [];
    const connection = host.context.database.connection;
    const runInTransactionAsync = connection.runInTransactionAsync.bind(connection);
    const queryAsync = connection.queryAsync.bind(connection);
    let saved = 0;
    connection.runInTransactionAsync = async work => {
      const result = await runInTransactionAsync(work);
      if (result instanceof WaitingMessage)
        saved += 1;
      return result;
    };
    connection.queryAsync = query => {
      if (saved === 2 && failed.length === 0 && query.text.includes("FROM waitingMessages WHERE chatId")) {
        failed.push(chat.id);
        return Promise.reject(failure);
      }
      return queryAsync(query);
    };
    const shown = host.listener.count(EventName.WaitingMessagesChanged);

    await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.paramsAsync(host, chat.id, "Steered"), MessageDelivery.Steer));
    const notKept = Resources.formatSteeredMessageNotKept(chat.id, Resources.formatFailureKind(failure));
    await host.until("the steered message shown again or its loss", async () => host.log.lines.includes(notKept)
      || host.listener.count(EventName.WaitingMessagesChanged) === shown + 2 && await WaitingSendsTests.sentAsync(host, chat.id) === "First,Steered");
    release();
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([chat.id]), JSON.stringify(failed));
    Assert.isTrue(host.log.lines.includes(Resources.formatWaitingMessagesNotShown(chat.id, Resources.formatFailureKind(failure))), host.log.lines.join("\n"));
    Assert.areEqual(JSON.stringify(["Steered"]), JSON.stringify(steers));
    Assert.areEqual("First,Steered", await WaitingSendsTests.sentAsync(host, chat.id));
    Assert.areEqual(0, (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.length);
    Assert.areEqual(shown + 2, host.listener.count(EventName.WaitingMessagesChanged));
  }

  @TestMethod
  public async sendsOneOfTwoQueueMessagesAddedToAnIdleChatAtOnceAndTheOtherOnceItsReplyEnds(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const release = WaitingSendsTests.holdFirst(host);
    const one = await WaitingSendsTests.paramsAsync(host, chat.id, "One");
    const two = await WaitingSendsTests.paramsAsync(host, chat.id, "Two");
    const notSent = `A waiting message in the chat ${chat.id} wasn't sent: `;

    await Promise.all([one, two].map(t => host.engine.addWaitingAsync(new WaitingMessageAddParams(t, MessageDelivery.Queue))));
    await host.adapter.requested(1);
    const whileHeld = (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.map(t => `${t.message.text}:${String(t.failure)}`).join();
    release();
    await host.until("the second message's send or failure", () => host.adapter.requests.length === 2 || host.log.lines.some(t => t.startsWith(notSent)));
    await host.engine.waitForIdle();

    Assert.areEqual("Two:null", whileHeld);
    Assert.areEqual("One,Two", await WaitingSendsTests.sentAsync(host, chat.id));
    Assert.areEqual(2, host.adapter.requests.length);
    Assert.areEqual(0, (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.length);
    Assert.areEqual(0, host.log.lines.filter(t => t.startsWith(notSent)).length, host.log.lines.join("\n"));
  }

  @TestMethod
  public async steersAWaitingMessageAsEditedWhileItsSteerWasStarting(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const steers: string[] = [];
    const release = WaitingSendsTests.holdFirst(host);
    WaitingSendsTests.notifyOnEvents(host);
    await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "First"));
    await host.adapter.requested(1);
    const added = await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.paramsAsync(host, chat.id, "Before the edit"),
      MessageDelivery.Steer));
    const edit = new WaitingMessageEditParams(added.id, await WaitingSendsTests.paramsAsync(host, chat.id, "After the edit"));
    const connection = host.context.database.connection;
    const queryAsync = connection.queryAsync.bind(connection);
    const editing: Promise<WaitingMessage>[] = [];
    connection.queryAsync = query => {
      const read = queryAsync(query);
      if (editing.length === 0 && query.text.includes("FROM waitingMessages WHERE chatId"))
        editing.push(host.engine.editWaitingAsync(edit));
      return read;
    };

    host.adapter.lastListener?.onSteerable?.(t => {
      steers.push(t.text);
      ChangeSignal.notify();
      return Promise.resolve(true);
    });
    await host.until("the steer", () => steers.length === 1);
    await Promise.all(editing);
    release();
    await host.engine.waitForIdle();

    Assert.areEqual(1, editing.length);
    Assert.isTrue(steers[0]?.includes("After the edit") === true, steers.join());
    Assert.areEqual("First,After the edit", await WaitingSendsTests.sentAsync(host, chat.id));
    Assert.areEqual(0, (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.length);
    Assert.areEqual(1, host.adapter.requests.length);
  }

  @TestMethod
  public async steersNothingForAWaitingMessageRemovedWhileItsSteerWasStarting(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const steers: string[] = [];
    const release = WaitingSendsTests.holdFirst(host);
    WaitingSendsTests.notifyOnEvents(host);
    await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "First"));
    await host.adapter.requested(1);
    const added = await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.paramsAsync(host, chat.id, "Removed"),
      MessageDelivery.Steer));
    const connection = host.context.database.connection;
    const queryAsync = connection.queryAsync.bind(connection);
    const removing: Promise<void>[] = [];
    connection.queryAsync = query => {
      const read = queryAsync(query);
      if (removing.length === 0 && query.text.includes("FROM waitingMessages WHERE chatId")) {
        removing.push(host.engine.removeWaitingAsync(new WaitingMessageIdParams(added.id)));
        ChangeSignal.notify();
      }
      return read;
    };

    host.adapter.lastListener?.onSteerable?.(t => {
      steers.push(t.text);
      return Promise.resolve(true);
    });
    await host.until("the removal", () => removing.length === 1);
    await Promise.all(removing);
    connection.queryAsync = queryAsync;
    release();
    await host.engine.waitForIdle();

    Assert.areEqual(String.empty, steers.join());
    Assert.areEqual("First", await WaitingSendsTests.sentAsync(host, chat.id));
    Assert.areEqual(0, (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.length);
    Assert.areEqual(1, host.adapter.requests.length);
  }

  @TestMethod
  public async logsAnAnswerThatCantBeSentOnceTheChatIsFreedAndSendsItAfterTheNextReply(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.questionPosts = [WaitingSendsTests.question()];
    host.adapter.holdTurn = () => {
      host.adapter.questionPosts = [];
      return Promise.resolve();
    };
    const gate = Promise.withResolvers<void>();
    const failure = new Error("The database is busy.");
    const checks = { armed: false, held: false, released: false, failed: 0 };
    const findOpenReplyAsync = host.messages.findOpenReplyAsync.bind(host.messages);
    host.messages.findOpenReplyAsync = async (chatId, transaction) => {
      if (checks.released && checks.failed === 0 && Object.isUndefined(transaction)) {
        checks.failed += 1;
        throw failure;
      }
      if (checks.armed && !checks.held && host.engine.activeRunCount === 0 && Object.isUndefined(transaction)) {
        checks.held = true;
        ChangeSignal.notify();
        await gate.promise;
      }
      return findOpenReplyAsync(chatId, transaction);
    };

    await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "First"));
    checks.armed = true;
    const idle = host.engine.waitForIdle();
    await host.until("the held idle check", () => checks.held);
    const [question] = await host.approvals.listAsync(new ChatIdParams(chat.id));
    Assert.isDefined(question);
    await host.engine.decideAsync(new ApprovalDecideParams(question.id, Resources.answerOptionId, [new QuestionAnswer("0", ["Web"], null)]));
    checks.released = true;
    gate.resolve();
    await idle;
    const line = Resources.formatQuestionReplyNotSent(chat.id, Resources.formatFailureKind(failure));
    const logged = host.log.lines.filter(t => t === line).length;
    const before = await WaitingSendsTests.sentAsync(host, chat.id);
    await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "Next"));
    await host.adapter.requested(3);
    await host.engine.waitForIdle();

    Assert.areEqual(1, checks.failed);
    Assert.areEqual(1, logged, host.log.lines.join("\n"));
    Assert.areEqual("First", before);
    Assert.areEqual("First,Next,> Which platform?\n\nWeb", await WaitingSendsTests.sentAsync(host, chat.id));
  }

  @TestMethod
  public async logsAWaitingSendThatFailsOnceTheChatIsFreedAndSendsItAfterTheAnswersReply(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.questionPosts = [WaitingSendsTests.question()];
    const failure = new Error("The database is busy.");
    const notSent = Resources.formatWaitingMessageNotSent(chat.id, Resources.formatFailureKind(failure));
    const checks = { first: String.empty, failing: false, failed: 0 };
    const findOpenReplyAsync = host.messages.findOpenReplyAsync.bind(host.messages);
    host.messages.findOpenReplyAsync = async (chatId, transaction) => {
      const open = await findOpenReplyAsync(chatId, transaction);
      if (checks.failing && Object.isUndefined(transaction) && !Object.isNull(open) && open.id !== checks.first) {
        checks.failed += 1;
        throw failure;
      }
      return open;
    };
    host.adapter.holdTurn = async request => {
      if (request === host.adapter.requests[0]) {
        host.adapter.questionPosts = [];
        await host.until("the posted question", async () => (await host.approvals.listAsync(new ChatIdParams(chat.id))).length === 1);
        const [question] = await host.approvals.listAsync(new ChatIdParams(chat.id));
        await host.engine.decideAsync(new ApprovalDecideParams(question?.id ?? String.empty, Resources.answerOptionId, [new QuestionAnswer("0", ["Web"], null)]));
        await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.paramsAsync(host, chat.id, "Queued"), MessageDelivery.Queue));
        checks.failing = true;
      }
      else if (request === host.adapter.requests[1]) {
        await host.until("the logged waiting send", () => host.log.lines.includes(notSent));
        checks.failing = false;
      }
    };

    const sent = await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "First"));
    checks.first = sent.replies[0]?.id ?? String.empty;
    await host.adapter.requested(3);
    await host.engine.waitForIdle();

    Assert.isTrue(checks.failed > 0, String(checks.failed));
    Assert.isTrue(host.log.lines.includes(notSent), host.log.lines.join("\n"));
    Assert.areEqual("First,> Which platform?\n\nWeb,Queued", await WaitingSendsTests.sentAsync(host, chat.id));
    Assert.areEqual(0, (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.length);
  }

  @TestMethod
  public async logsTheWaitingSendAfterASteerWhenItFailsAndKeepsSending(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const failure = new Error("The database is busy.");
    const stopped = Resources.formatChatSendingStopped(chat.id, Resources.formatFailureKind(failure));
    const checks = { failing: false };
    const release = WaitingSendsTests.offerSteer(host, () => {
      checks.failing = true;
      return Promise.resolve(true);
    });
    const findOpenReplyAsync = host.messages.findOpenReplyAsync.bind(host.messages);
    host.messages.findOpenReplyAsync = async (chatId, transaction) => {
      if (checks.failing && Object.isUndefined(transaction)) {
        checks.failing = false;
        throw failure;
      }
      return await findOpenReplyAsync(chatId, transaction);
    };
    await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "First"));
    await host.adapter.requested(1);

    await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.paramsAsync(host, chat.id, "Steered"), MessageDelivery.Steer));
    await host.until("the logged stop", () => host.log.lines.includes(stopped));
    release();
    await host.engine.waitForIdle();
    await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "Later"));
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([stopped]), JSON.stringify(host.log.besidesSessions), host.log.besidesSessions.join("\n"));
    Assert.areEqual("First,Steered,Later", await WaitingSendsTests.sentAsync(host, chat.id));
    Assert.areEqual(2, host.adapter.requests.length);
  }

  @TestMethod
  public async givesEachWaitingMessageALaterTimeThanTheOneBeforeEvenInTheSameMillisecond(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const release = WaitingSendsTests.holdFirst(host);
    await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "First"));
    await host.adapter.requested(1);

    const added: WaitingMessage[] = [];
    for (let i = 0; i < 20; i++)
      added.push(await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.paramsAsync(host, chat.id, `Waiting ${i}`), MessageDelivery.Queue)));
    release();
    await host.adapter.requested(21);
    await host.engine.waitForIdle();

    Assert.areEqual("", added.slice(1).filter((t, i) => t.createdAt <= (added[i]?.createdAt ?? "")).map(t => t.createdAt).join());
  }

  @TestMethod
  public async answersWithAKeptWaitingMessageAndLogsWhenItsDeliveryFails(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const findOpenReplyAsync = host.messages.findOpenReplyAsync.bind(host.messages);
    let failing = true;
    host.messages.findOpenReplyAsync = async (chatId, transaction) => {
      if (failing)
        throw new Error("The disk is full");
      return await findOpenReplyAsync(chatId, transaction);
    };

    const added = await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.paramsAsync(host, chat.id, "Kept"), MessageDelivery.Queue));
    const now = await host.engine.sendWaitingNowAsync(new WaitingMessageIdParams(added.id));
    const listed = (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages;
    failing = false;

    Assert.areEqual(added.id, listed.map(t => t.id).join(","));
    Assert.areEqual(MessageDelivery.StopAndSend, now.delivery);
    Assert.areEqual(0, host.adapter.requests.length);
    const line = Resources.formatWaitingMessageNotDelivered(chat.id, "Error");
    Assert.areEqual(JSON.stringify([line, line]), JSON.stringify(host.log.lines.filter(t => t.includes("not delivered"))));
  }

  @TestMethod
  public async stopsTheRunningReplyForAStopAndSendMessageAndSendsItBeforeTheQueuedOnes(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    WaitingSendsTests.holdFirstUntilStopped(host);
    const first = await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "First"));
    await host.adapter.requested(1);

    await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.paramsAsync(host, chat.id, "Later"), MessageDelivery.Queue));
    const now = await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.paramsAsync(host, chat.id, "Now"), MessageDelivery.StopAndSend));
    await host.adapter.requested(3);
    await host.engine.waitForIdle();

    Assert.areEqual(MessageDelivery.StopAndSend, now.delivery);
    Assert.areEqual(MessageStatus.Cancelled, (await host.messages.findAsync(first.replies[0]?.id ?? ""))?.status);
    Assert.areEqual("First,Now,Later", await WaitingSendsTests.sentAsync(host, chat.id));
  }

  @TestMethod
  public async sendsAQueuedMessageAfterTheAnswersToTheReplysQuestionsAndBeforeItsReadyWake(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project);
    const second = await host.createChatAsync(project);
    const provider = await host.createProviderAsync();
    const alice = await host.teammates.createAsync(new TeammateCreateParams("Alice", null, provider.id, Harness.Provider, null, null));
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", null, provider.id, Harness.Provider, null, null));
    const queuedParams = await WaitingSendsTests.paramsAsync(host, first.id, "Queued");
    host.adapter.questionPosts = [new QuestionAsk("msg-1", "request_user_input_async",
      [new ApprovalQuestion("0", "", "Which platform?", [new QuestionOption("Web", "")], false, true, false)])];
    host.adapter.holdTurn = async request => {
      if (request !== host.adapter.requests[0])
        return;
      host.adapter.questionPosts = [];
      const wake = new MessageSendParams(second.id, "@Bob fix it", null, null, [], [bob.id], null, SenderEnvironment.read(request.environment), true);
      await host.engine.sendAsync(wake);
      await host.until("the ready wake", async () => (await host.context.database.connection.queryAsync(new SqlQuery("SELECT state FROM chatWakes")))
        .map(t => t.readString("state")).join() === "Ready");
      await host.until("the posted question", async () => (await host.approvals.listAsync(new ChatIdParams(first.id))).length === 1);
      const [question] = await host.approvals.listAsync(new ChatIdParams(first.id));
      await host.engine.decideAsync(new ApprovalDecideParams(question?.id ?? "", Resources.answerOptionId, [new QuestionAnswer("0", ["Web"], null)]));
      await host.engine.addWaitingAsync(new WaitingMessageAddParams(queuedParams, MessageDelivery.Queue));
    };

    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice ask Bob", null, null, [], [alice.id]));
    await host.adapter.requested(5);
    await host.engine.waitForIdle();
    const people = (await host.messages.listAsync(new MessageListParams(first.id, null))).filter(t => t.author === MessageAuthor.User).map(t => t.details[0]);

    Assert.areEqual("@Alice ask Bob|> Which platform?\n\nWeb|Queued", people.slice(0, 3).map(t => t?.text).join("|"));
    Assert.isTrue(JSON.stringify(people[3]?.payload ?? null).includes(ProtocolResources.chatWakeSource), JSON.stringify(people[3] ?? null));
    Assert.areEqual(4, people.length);
  }

  @TestMethod
  public async sendsAnAnswerGivenWhileTheEndedRepliesWaitingSendHoldsTheChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.questionPosts = [new QuestionAsk("msg-1", "request_user_input_async",
      [new ApprovalQuestion("0", "", "Which platform?", [new QuestionOption("Web", "")], false, true, false)])];
    host.adapter.holdTurn = () => {
      host.adapter.questionPosts = [];
      return Promise.resolve();
    };
    const gate = Promise.withResolvers<void>();
    const checks = { armed: false, held: false, released: false, after: 0 };
    const findOpenReplyAsync = host.messages.findOpenReplyAsync.bind(host.messages);
    host.messages.findOpenReplyAsync = async (chatId, transaction) => {
      if (checks.released)
        checks.after += 1;
      else if (checks.armed && !checks.held && host.engine.activeRunCount === 0 && Object.isUndefined(transaction)) {
        checks.held = true;
        ChangeSignal.notify();
        await gate.promise;
      }
      return findOpenReplyAsync(chatId, transaction);
    };

    await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "First"));
    checks.armed = true;
    const idle = host.engine.waitForIdle();
    await host.until("the held idle check", () => checks.held);
    const [question] = await host.approvals.listAsync(new ChatIdParams(chat.id));
    Assert.isDefined(question);
    await host.engine.decideAsync(new ApprovalDecideParams(question.id, Resources.answerOptionId, [new QuestionAnswer("0", ["Web"], null)]));
    checks.released = true;
    gate.resolve();
    await idle;
    const retried = checks.after;

    Assert.isTrue(retried > 0, String(retried));
    await host.adapter.requested(2);
    await host.engine.waitForIdle();
    Assert.areEqual("First,> Which platform?\n\nWeb", await WaitingSendsTests.sentAsync(host, chat.id));
  }

  @TestMethod
  public async stopsTryingAgainWhenSendsWereRefusedWhileAnAnswerAndThenItsRetryCheckedForTheRunningReply(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const release = WaitingSendsTests.holdFirst(host);
    host.adapter.questionPosts = [new QuestionAsk("msg-1", "request_user_input_async",
      [new ApprovalQuestion("0", "", "Which platform?", [new QuestionOption("Web", "")], false, true, false)])];
    await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "First"));
    await host.until("the posted question", async () => (await host.approvals.listAsync(new ChatIdParams(chat.id))).length === 1);
    host.adapter.questionPosts = [];
    const [question] = await host.approvals.listAsync(new ChatIdParams(chat.id));
    Assert.isDefined(question);
    const gates = [Promise.withResolvers<void>(), Promise.withResolvers<void>()];
    const never = Promise.withResolvers<void>();
    let checks = 0;
    const findOpenReplyAsync = host.messages.findOpenReplyAsync.bind(host.messages);
    host.messages.findOpenReplyAsync = async (chatId, transaction) => {
      if (Object.isUndefined(transaction)) {
        const gate = gates[checks];
        checks += 1;
        ChangeSignal.notify();
        await (checks > 50 ? never : gate)?.promise;
      }
      return findOpenReplyAsync(chatId, transaction);
    };

    const deciding = host.engine.decideAsync(new ApprovalDecideParams(question.id, Resources.answerOptionId, [new QuestionAnswer("0", ["Web"], null)]));
    for (const [index, gate] of gates.entries()) {
      await host.until("the held check", () => checks > index);
      const queued = await WaitingSendsTests.paramsAsync(host, chat.id, `Queued ${String(index + 1)}`);
      await host.engine.addWaitingAsync(new WaitingMessageAddParams(queued, MessageDelivery.Queue));
      gate.resolve();
    }
    await deciding;
    await new Promise(resolve => setImmediate(resolve));

    Assert.areEqual(gates.length + 1, checks);
    release();
    await host.adapter.requested(4);
    await host.engine.waitForIdle();
    Assert.areEqual("First,> Which platform?\n\nWeb,Queued 1,Queued 2", await WaitingSendsTests.sentAsync(host, chat.id));
  }

  @TestMethod
  public async keepsAWaitingMessagesFilesUntilItIsSentEditedRemovedOrItsChatDeleted(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const other = await host.createChatAsync(project);
    const folder = (...names: string[]): string => join(host.directory.path, "attachments", "waiting-files", ...names);
    const prepare = (): MessageAttachment => host.engine.prepareAttachment(new AttachmentInput("a.txt", "text/plain", "YQ==", null));
    const addAsync = (params: MessageSendParams): Promise<WaitingMessage> => host.engine.addWaitingAsync(new WaitingMessageAddParams(params, MessageDelivery.Queue));
    const release = WaitingSendsTests.holdFirst(host);
    await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "First"));
    await host.adapter.requested(1);

    const prepared = prepare();
    const sent = await addAsync(await WaitingSendsTests.withFileAsync(host, chat.id, "Sent", prepared));
    const edited = await addAsync(await WaitingSendsTests.withFileAsync(host, chat.id, "Edited", prepared));
    const removed = await addAsync(await WaitingSendsTests.withFileAsync(host, chat.id, "Removed", prepared));
    host.engine.discardAttachment(prepared);
    host.attachments.remove(AttachmentNames.draftFolder(chat.id));
    const held = [sent, edited, removed].map(t => readdirSync(folder(chat.id, t.id)).length).join();
    await host.engine.editWaitingAsync(new WaitingMessageEditParams(edited.id, await WaitingSendsTests.paramsAsync(host, chat.id, "Edited, no file")));
    await host.engine.removeWaitingAsync(new WaitingMessageIdParams(removed.id));
    Assert.areEqual("1,1,1|true,false,false", [held, [sent, edited, removed].map(t => existsSync(folder(chat.id, t.id))).join()].join("|"));
    release();
    await host.adapter.requested(3);
    await host.engine.waitForIdle();
    const message = (await host.messages.listAsync(new MessageListParams(chat.id, null))).find(t => t.details[0]?.text === "Sent");
    Assert.areEqual("a", readFileSync(message?.attachments[0]?.path ?? "", "utf8"));
    Assert.isFalse(existsSync(folder(chat.id, sent.id)));

    const kept = prepare();
    await addAsync(new MessageSendParams(other.id, "To nobody", null, null, [new AttachmentInput(kept.name, kept.mediaType, null, kept.path)],
      [], "teammate-gone"));
    await host.until("the failed message kept", async () => (await host.engine.listWaitingAsync(new ChatIdParams(other.id))).messages.some(t => !Object.isNull(t.failure)));
    const before = existsSync(folder(other.id));
    await host.chats.deleteAsync(new ChatIdParams(other.id));
    Assert.areEqual("true|false", [before, existsSync(folder(other.id))].join("|"));
  }

  @TestMethod
  public async refusesAMessageWhoseFileCantBeCopiedAndQueuesNothing(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const release = WaitingSendsTests.holdFirst(host);
    await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "First"));
    await host.adapter.requested(1);
    const prepared = host.engine.prepareAttachment(new AttachmentInput("a.txt", "text/plain", "YQ==", null));
    host.engine.discardAttachment(prepared);
    const lost = await WaitingSendsTests.withFileAsync(host, chat.id, "Lost", prepared);

    const refused = await Assert.throwsAsync(() => host.engine.addWaitingAsync(new WaitingMessageAddParams(lost, MessageDelivery.Queue)), ServiceException);
    release();
    await host.engine.waitForIdle();

    Assert.areEqual(`${ErrorCode.NotFound}|true`, [refused.info.name, refused.message.includes("a.txt")].join("|"));
    Assert.areEqual(0, (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.length);
    Assert.isFalse(existsSync(join(host.directory.path, "attachments", "waiting-files", chat.id)));
    Assert.areEqual("First", await WaitingSendsTests.sentAsync(host, chat.id));
  }

  @TestMethod
  public async sendsAKeptMessageFromItsCopiedFileAfterARestartAndRemovesTheCopy(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const [copy] = new AttachmentStore(host.directory.path).saveWaiting(chat.id, "waiting-1", [new AttachmentInput("a.txt", "text/plain", "YQ==", null)]);
    const params = await host.askAsync(new MessageSendParams(chat.id, "With a file", null, null, [new AttachmentInput("a.txt", "text/plain", null, copy?.path ?? "")]),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id);
    const kept = new WaitingMessage("waiting-1", MessageDelivery.Queue, params, "2026-11-03T00:00:00.000Z");
    await host.context.database.connection.executeAsync(new SqlQuery("INSERT INTO waitingMessages (id, chatId, json, updatedAt) VALUES (?, ?, ?, 't')",
      [kept.id, chat.id, JSON.stringify(kept.toJson())]));

    await host.engine.reconcileAsync();
    await host.adapter.requested(1);
    await host.engine.waitForIdle();
    const sent = (await host.messages.listAsync(new MessageListParams(chat.id, null))).find(t => t.author === MessageAuthor.User);

    Assert.areEqual("With a file|a", [sent?.details[0]?.text, readFileSync(sent?.attachments[0]?.path ?? "", "utf8")].join("|"));
    Assert.isFalse(existsSync(join(host.directory.path, "attachments", "waiting-files", chat.id, "waiting-1")));
  }

  @TestMethod
  public async sendsAnAnswerThatNamesAnotherTeammateToTheOneThatAskedAlone(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const question = await WaitingSendsTests.askedAsync(host, chat);

    await host.engine.decideAsync(new ApprovalDecideParams(question.id, Resources.answerOptionId, [new QuestionAnswer("0", [], "Ask @Bob first")]));
    await host.adapter.requested(2);
    await host.engine.waitForIdle();
    const replies = (await host.messages.listAsync(new MessageListParams(chat.id, null))).filter(t => t.author === MessageAuthor.Provider);

    Assert.areEqual("Ask me,> Which platform?\n\nAsk @Bob first", await WaitingSendsTests.sentAsync(host, chat.id));
    Assert.areEqual(2, replies.length);
    Assert.areEqual(1, new Set(replies.map(t => t.teammateId)).size);
    Assert.areEqual(0, (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.length);
  }

  @TestMethod
  public async keepsARefusedAnswerWaitingWithItsReasonUntilThePersonSendsIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const question = await WaitingSendsTests.askedAsync(host, chat);
    WaitingSendsTests.notifyOnEvents(host);
    const provider = await host.providerOfAsync();
    await host.providers.setEnabledAsync(new ProviderEnabledParams(provider.id, false));

    await host.engine.decideAsync(new ApprovalDecideParams(question.id, Resources.answerOptionId, [new QuestionAnswer("0", [], "Ask @Bob first")]));
    await host.until("the answer that waits", async () => (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.length === 1);
    await host.engine.waitForIdle();
    const kept = Listed.at((await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages, 0);
    const unsent = (await host.approvals.listUnsentAnswersAsync()).length;
    const shown = host.listener.events.filter(t => t.name === EventName.WaitingMessagesChanged)
      .flatMap(t => WaitingMessagesPayload.fromJson(t.payload).messages).map(t => t.id);
    await host.providers.setEnabledAsync(new ProviderEnabledParams(provider.id, true));
    await host.engine.sendWaitingNowAsync(new WaitingMessageIdParams(kept.id));
    await host.adapter.requested(2);
    await host.engine.waitForIdle();
    const replies = (await host.messages.listAsync(new MessageListParams(chat.id, null))).filter(t => t.author === MessageAuthor.Provider);

    Assert.areEqual("> Which platform?\n\nAsk @Bob first", kept.message.text);
    Assert.isFalse(String.isNullOrWhitespace(kept.failure));
    Assert.areEqual(0, unsent);
    Assert.isTrue(shown.includes(kept.id));
    Assert.areEqual("Ask me,> Which platform?\n\nAsk @Bob first", await WaitingSendsTests.sentAsync(host, chat.id));
    Assert.areEqual(1, new Set(replies.map(t => t.teammateId)).size);
    Assert.areEqual(0, (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.length);
  }

  @TestMethod
  public async sendsAnEditedRefusedAnswerThatStillNamesAnotherTeammateOnlyToTheOneThatAsked(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const question = await WaitingSendsTests.askedAsync(host, chat);
    WaitingSendsTests.notifyOnEvents(host);
    const provider = await host.providerOfAsync();
    await host.providers.setEnabledAsync(new ProviderEnabledParams(provider.id, false));
    await host.engine.decideAsync(new ApprovalDecideParams(question.id, Resources.answerOptionId, [new QuestionAnswer("0", [], "Ask @Bob first")]));
    await host.until("the answer that waits", async () => (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.length === 1);
    await host.engine.waitForIdle();
    const kept = Listed.at((await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages, 0);

    await host.engine.editWaitingAsync(new WaitingMessageEditParams(kept.id, new MessageSendParams(chat.id, "Ask @Bob later", kept.message.requested,
      kept.message.providerId, [], [], kept.message.responderTeammateId, null, false, [], false, true)));
    const edited = Listed.at((await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages, 0).message;
    await host.providers.setEnabledAsync(new ProviderEnabledParams(provider.id, true));
    await host.engine.sendWaitingNowAsync(new WaitingMessageIdParams(kept.id));
    await host.adapter.requested(2);
    await host.engine.waitForIdle();
    const replies = (await host.messages.listAsync(new MessageListParams(chat.id, null))).filter(t => t.author === MessageAuthor.Provider);

    Assert.areEqual("Ask @Bob later", edited.text);
    Assert.isTrue(edited.answersQuestion);
    Assert.areEqual(kept.message.responderTeammateId, edited.responderTeammateId);
    Assert.areEqual("Ask me,Ask @Bob later", await WaitingSendsTests.sentAsync(host, chat.id));
    Assert.areEqual(2, replies.length);
    Assert.areEqual(1, new Set(replies.map(t => t.teammateId)).size);
  }

  @TestMethod
  public async sendsAnEditedRefusedAnswerThatCarriesAnotherTeammatesFlagOnlyToTheOneThatAskedAndKeepsTheFlag(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const question = await WaitingSendsTests.askedAsync(host, chat);
    const bob = Listed.at((await host.teammates.listAsync()).filter(t => t.name === "Bob"), 0);
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob look", null, null, [], [bob.id]));
    await host.engine.waitForIdle();
    const reply = Listed.at((await host.messages.listAsync(new MessageListParams(chat.id, null))).filter(t => t.teammateId === bob.id), 0);
    const flag = await host.personFlags.addAsync(reply, "Which branch?");
    WaitingSendsTests.notifyOnEvents(host);
    const provider = await host.providerOfAsync();
    await host.providers.setEnabledAsync(new ProviderEnabledParams(provider.id, false));
    await host.engine.decideAsync(new ApprovalDecideParams(question.id, Resources.answerOptionId, [new QuestionAnswer("0", [], "The web")]));
    await host.until("the answer that waits", async () => (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.length === 1);
    await host.engine.waitForIdle();
    const kept = Listed.at((await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages, 0);

    await host.engine.editWaitingAsync(new WaitingMessageEditParams(kept.id, new MessageSendParams(chat.id, "> Which branch?\n\nThe web", kept.message.requested,
      kept.message.providerId, [], [], kept.message.responderTeammateId, null, false, [flag.id], false, true)));
    await host.providers.setEnabledAsync(new ProviderEnabledParams(provider.id, true));
    await host.engine.sendWaitingNowAsync(new WaitingMessageIdParams(kept.id));
    await host.adapter.requested(3);
    await host.engine.waitForIdle();
    const replies = (await host.messages.listAsync(new MessageListParams(chat.id, null))).filter(t => t.author === MessageAuthor.Provider);

    Assert.areEqual(3, replies.length);
    Assert.areEqual(kept.message.responderTeammateId, replies.at(-1)?.teammateId);
    Assert.areNotEqual(bob.id, replies.at(-1)?.teammateId);
    Assert.areEqual(flag.id, (await host.personFlags.listAsync()).map(t => t.id).join(","));
  }

  @TestMethod
  public async keepsAnEditedAnswerInAnOrganizationChatAnAnswerThroughASecondEditThatCarriesAFlag(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const builder = await WaitingSendsTests.placedTeammateAsync(host, "Builder");
    const chat = await WaitingSendsTests.organizationChatAsync(host, builder);
    host.adapter.questionPosts = [WaitingSendsTests.question()];
    await host.engine.sendAsync(new MessageSendParams(chat.id, "Ask me", null, null, [], [], builder.id));
    await host.engine.waitForIdle();
    host.adapter.questionPosts = [];
    const question = Listed.at(await host.approvals.listAsync(new ChatIdParams(chat.id)), 0);
    const reply = Listed.at((await host.messages.listAsync(new MessageListParams(chat.id, null))).filter(t => t.author === MessageAuthor.Provider), 0);
    const flag = await host.personFlags.addAsync(reply, "Which branch?");
    WaitingSendsTests.notifyOnEvents(host);
    await host.providers.setEnabledAsync(new ProviderEnabledParams(builder.providerId, false));
    await host.engine.decideAsync(new ApprovalDecideParams(question.id, Resources.answerOptionId, [new QuestionAnswer("0", [], "The web")]));
    const waitingAsync = async (): Promise<readonly WaitingMessage[]> => (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages;
    await host.until("the answer that waits", async () => (await waitingAsync()).length === 1);
    await host.engine.waitForIdle();

    const edits: MessageSendParams[] = [];
    for (const text of ["The web, please", "The web and the phone"]) {
      const { id, message } = Listed.at(await waitingAsync(), 0);
      await host.engine.editWaitingAsync(new WaitingMessageEditParams(id, new MessageSendParams(chat.id, text, message.requested, message.providerId, [], [],
        message.responderTeammateId, null, false, [flag.id], false, message.answersQuestion)));
      edits.push(Listed.at(await waitingAsync(), 0).message);
    }

    Assert.areEqual("The web, please,The web and the phone", edits.map(t => t.text).join(","));
    Assert.areEqual("true,true", edits.map(t => t.answersQuestion).join(","));
    Assert.areEqual(`${builder.id},${builder.id}`, edits.map(t => t.responderTeammateId).join(","));
    Assert.areEqual(0, edits.flatMap(t => t.answeredFlagIds).length);
    Assert.areEqual(flag.id, (await host.personFlags.listAsync()).map(t => t.id).join(","));
  }

  @TestMethod
  public async sendsAQueuedMessageOnceEveryAnswerBeforeItFailedToSend(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const other = await host.createProviderAsync();
    const ask = (id: string): QuestionAsk => new QuestionAsk(id, "request_user_input_async",
      [new ApprovalQuestion("0", "", "Which platform?", [new QuestionOption("Web", "")], false, true, false)]);
    host.adapter.questionPosts = [ask("msg-1"), ask("msg-2")];
    const release = WaitingSendsTests.holdFirst(host);
    await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "Ask me"));
    await host.until("the posted questions", async () => (await host.approvals.listAsync(new ChatIdParams(chat.id))).length === 2);
    host.adapter.questionPosts = [];
    for (const question of await host.approvals.listAsync(new ChatIdParams(chat.id)))
      await host.engine.decideAsync(new ApprovalDecideParams(question.id, Resources.answerOptionId, [new QuestionAnswer("0", ["Web"], null)]));
    await host.engine.addWaitingAsync(new WaitingMessageAddParams(await host.askAsync(new MessageSendParams(chat.id, "Queued", null, null),
      new RequestedSettings("fake", null, null), other.id),
      MessageDelivery.Queue));
    await host.providers.setEnabledAsync(new ProviderEnabledParams((await host.providerOfAsync()).id, false));

    release();
    await host.adapter.requested(2);
    await host.engine.waitForIdle();

    Assert.areEqual(2, host.log.lines.filter(t => t === Resources.formatQuestionReplyNotSent(chat.id, "ServiceException")).length, host.log.lines.join("\n"));
    Assert.isTrue(host.adapter.requests[1]?.prompt.includes("Queued") === true, String(host.adapter.requests[1]?.prompt));
    Assert.areEqual("> Which platform?\n\nWeb|> Which platform?\n\nWeb",
      (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.filter(t => !Object.isNull(t.failure)).map(t => t.message.text).join("|"));
  }

  @TestMethod
  public async keepsTheQueueEditsRemovalsAndDeletesGoingWhenAWaitingMessagesFilesCantBeRemoved(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.attachments.remove = () => {
      throw new Error("The folder is busy");
    };
    const release = WaitingSendsTests.holdFirst(host);
    await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "First"));
    await host.adapter.requested(1);
    const addAsync = async (text: string): Promise<WaitingMessage> => host.engine.addWaitingAsync(new WaitingMessageAddParams(
      await WaitingSendsTests.paramsAsync(host, chat.id, text), MessageDelivery.Queue));
    const a = await addAsync("A");
    const prepared = host.engine.prepareAttachment(new AttachmentInput("b.txt", "text/plain", "YQ==", null));
    const b = await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.withFileAsync(host, chat.id, "B", prepared), MessageDelivery.Queue));
    const c = await addAsync("C");

    const edited = await host.engine.editWaitingAsync(new WaitingMessageEditParams(b.id, await WaitingSendsTests.paramsAsync(host, chat.id, "B, edited")));
    await host.engine.removeWaitingAsync(new WaitingMessageIdParams(c.id));
    release();
    await host.adapter.requested(3);
    await host.engine.waitForIdle();
    const sent = await WaitingSendsTests.sentAsync(host, chat.id);
    await host.chats.deleteAsync(new ChatIdParams(chat.id));
    const logged = (line: string): number => host.log.lines.filter(t => t === line).length;

    Assert.areEqual("First,A,B, edited", sent);
    Assert.areEqual("B, edited", edited.message.text);
    Assert.areEqual("1,2,1,1", [Resources.formatWaitingFilesNotRemoved(a.id, "Error"), Resources.formatWaitingFilesNotRemoved(b.id, "Error"),
      Resources.formatWaitingFilesNotRemoved(c.id, "Error"), Resources.formatChatWaitingFilesNotRemoved(chat.id, "Error")].map(logged).join(), host.log.lines.join("|"));
    Assert.isNull(await host.chats.findAsync(chat.id));
  }

  @TestMethod
  public async keepsAtAStartTheWaitingFilesNoMessageHoldsAndFinishesARemovalCutShort(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const file = [new AttachmentInput("a.txt", "text/plain", "YQ==", null)];
    for (const id of ["waiting-0", "waiting-unknown", "waiting-removed"])
      host.attachments.saveWaiting(chat.id, id, file);
    await host.context.database.connection.runInTransactionAsync(t =>
      host.context.owedRemovals.addAsync(OwedRemovalKind.Attachment, [AttachmentNames.waitingFolder(chat.id, "waiting-removed")], t));
    await host.context.database.connection.executeAsync(new SqlQuery("INSERT INTO waitingMessages (id, chatId, json, updatedAt) VALUES ('waiting-0', ?, '{', 't')",
      [chat.id]));

    await host.drafts.sweepAsync();
    await host.engine.reconcileAsync();
    await host.engine.waitForIdle();

    Assert.areEqual("waiting-0,waiting-unknown", WaitingSendsTests.waitingFolders(host, chat.id).join());
    Assert.areEqual(0, (await host.context.owedRemovals.listAsync(OwedRemovalKind.Attachment)).length);
  }

  @TestMethod
  public async sendsAMessageAddedToAnIdleChatAtOnceAndSendNowStopsTheReplyForAQueuedOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const idle = await host.createChatAsync(project);
    const chat = await host.createChatAsync(project);
    await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.paramsAsync(host, idle.id, "Idle"), MessageDelivery.StopAndSend));
    await host.adapter.requested(1);
    await host.engine.waitForIdle();
    WaitingSendsTests.holdFirstUntilStopped(host, 2);
    const running = await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "Running"));
    await host.adapter.requested(2);

    const queued = await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.paramsAsync(host, chat.id, "Queued"), MessageDelivery.Queue));
    const now = await host.engine.sendWaitingNowAsync(new WaitingMessageIdParams(queued.id));
    await host.adapter.requested(3);
    await host.engine.waitForIdle();

    Assert.areEqual(`${queued.id}|StopAndSend`, [now.id, now.delivery].join("|"));
    Assert.areEqual(MessageStatus.Cancelled, (await host.messages.findAsync(running.replies[0]?.id ?? ""))?.status);
    Assert.areEqual("Idle", await WaitingSendsTests.sentAsync(host, idle.id));
    Assert.areEqual("Running,Queued", await WaitingSendsTests.sentAsync(host, chat.id));
  }

  @TestMethod
  public async refusesAWaitingMessageWhoseMentionsArentThoseOfItsTextAndAddsNothing(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const provider = await host.createProviderAsync();
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", null, provider.id, Harness.Provider, null, null));
    const release = WaitingSendsTests.holdFirst(host);
    await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "First"));
    await host.adapter.requested(1);

    const refused = await Assert.throwsAsync(() => host.engine.addWaitingAsync(new WaitingMessageAddParams(
      new MessageSendParams(chat.id, "Check X", null, null, [], [bob.id]), MessageDelivery.Queue)), ServiceException);
    const listed = (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.length;
    release();
    await host.engine.waitForIdle();

    Assert.areEqual(`${ErrorCode.Conflict}:${Resources.waitingMentionsMismatch}`, `${refused.info.name}:${refused.message}`);
    Assert.areEqual(0, listed);
    Assert.areEqual("First", await WaitingSendsTests.sentAsync(host, chat.id));
  }

  @TestMethod
  public async refusesAWaitingMessageWithASenderTokenAsInvalidBeforeItsMentions(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const provider = await host.createProviderAsync();
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", null, provider.id, Harness.Provider, null, null));
    const release = WaitingSendsTests.holdFirst(host);
    await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "First"));
    await host.adapter.requested(1);

    let refused: unknown = null;
    await host.engine.addWaitingAsync(new WaitingMessageAddParams(new MessageSendParams(chat.id, "Check X", null, null, [], [bob.id], null, "sender-token"),
      MessageDelivery.Queue)).catch((error: unknown) => refused = error);
    const listed = (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.length;
    release();
    await host.engine.waitForIdle();
    const described = RequestDispatcher.describe(refused);

    Assert.areEqual(`${ErrorCode.InvalidParams}:${ProtocolResources.waitingFromPersonOnly} (Parameter '${ProtocolResources.messageField}'):0`,
      `${described.name}:${described.message}:${listed}`);
  }

  @TestMethod
  public async refusesAnEditWhoseMentionsArentThoseOfItsNewTextAndKeepsTheMessageAsItWas(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const provider = await host.createProviderAsync();
    const alice = await host.teammates.createAsync(new TeammateCreateParams("Alice", null, provider.id, Harness.Provider, null, null));
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", null, provider.id, Harness.Provider, null, null));
    const release = WaitingSendsTests.holdFirst(host);
    await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "First"));
    await host.adapter.requested(1);
    const send = (text: string, mentioned: readonly string[]): MessageSendParams => new MessageSendParams(chat.id, text, null, null, [], mentioned);
    const waiting = await host.engine.addWaitingAsync(new WaitingMessageAddParams(send("@Bob check X", [bob.id]), MessageDelivery.Queue));

    const refused = await Assert.throwsAsync(() => host.engine.editWaitingAsync(new WaitingMessageEditParams(waiting.id, send("@Alice check X", [bob.id]))),
      ServiceException);
    const kept = (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.map(t => `${t.message.text}:${t.message.mentionedTeammateIds.join(",")}`);
    await host.engine.editWaitingAsync(new WaitingMessageEditParams(waiting.id, send("@Alice check X", [alice.id])));
    release();
    await host.adapter.requested(2);
    await host.engine.waitForIdle();

    Assert.areEqual(`${ErrorCode.Conflict}:${Resources.waitingMentionsMismatch}`, `${refused.info.name}:${refused.message}`);
    Assert.areEqual(`@Bob check X:${bob.id}`, kept.join("|"));
    Assert.areEqual("First,@Alice check X", await WaitingSendsTests.sentAsync(host, chat.id));
    Assert.areEqual(0, (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.length);
  }

  @TestMethod
  public async editsAWaitingMessageInItsPlaceRemovesOneAndRefusesUnknownOnesAndAnotherChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const other = await host.createChatAsync();
    const release = WaitingSendsTests.holdFirst(host);
    await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "First"));
    await host.adapter.requested(1);
    const addAsync = async (text: string): Promise<WaitingMessage> => host.engine.addWaitingAsync(new WaitingMessageAddParams(
      await WaitingSendsTests.paramsAsync(host, chat.id, text), MessageDelivery.Queue));
    const a = await addAsync("A");
    const b = await addAsync("B");
    const c = await addAsync("C");

    const edited = await host.engine.editWaitingAsync(new WaitingMessageEditParams(a.id, await WaitingSendsTests.paramsAsync(host, chat.id, "A, edited")));
    await host.engine.removeWaitingAsync(new WaitingMessageIdParams(b.id));
    const refusalWorks: (() => Promise<unknown>)[] = [
      async () => host.engine.editWaitingAsync(new WaitingMessageEditParams(c.id, await WaitingSendsTests.paramsAsync(host, other.id, "Elsewhere"))),
      async () => host.engine.editWaitingAsync(new WaitingMessageEditParams("gone", await WaitingSendsTests.paramsAsync(host, chat.id, "X"))),
      () => host.engine.removeWaitingAsync(new WaitingMessageIdParams("gone")),
      () => host.engine.sendWaitingNowAsync(new WaitingMessageIdParams("gone")),
      () => host.engine.listWaitingAsync(new ChatIdParams("no-chat")),
      async () => host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.paramsAsync(host, "no-chat", "X"), MessageDelivery.Queue))
    ];
    const refusals: string[] = [];
    for (const work of refusalWorks)
      refusals.push((await Assert.throwsAsync(work, ServiceException)).info.name);
    const listed = (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.map(t => `${t.id === a.id ? "a" : "c"}:${t.message.text}`);
    release();
    await host.adapter.requested(3);
    await host.engine.waitForIdle();

    Assert.areEqual(a.createdAt, edited.createdAt);
    Assert.areEqual("a:A, edited,c:C", listed.join(","));
    Assert.areEqual([ErrorCode.InvalidParams, ErrorCode.NotFound, ErrorCode.NotFound, ErrorCode.NotFound, ErrorCode.NotFound, ErrorCode.NotFound].join(","),
      refusals.join(","));
    Assert.areEqual("First,A, edited,C", await WaitingSendsTests.sentAsync(host, chat.id));
  }

  @TestMethod
  public async keepsAMessageWhoseSendFailsWithWhyAndSendsTheNextThenTheEditedOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const release = WaitingSendsTests.holdFirst(host);
    await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "First"));
    await host.adapter.requested(1);
    const unknown = new MessageSendParams(chat.id, "To nobody", null, null, [], [], "teammate-gone");
    const failing = await host.engine.addWaitingAsync(new WaitingMessageAddParams(unknown, MessageDelivery.Queue));
    await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.paramsAsync(host, chat.id, "Next"), MessageDelivery.Queue));

    release();
    await host.adapter.requested(2);
    await host.engine.waitForIdle();
    const kept = (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages;
    await host.engine.editWaitingAsync(new WaitingMessageEditParams(failing.id, await WaitingSendsTests.paramsAsync(host, chat.id, "To the chat")));
    await host.adapter.requested(3);
    await host.engine.waitForIdle();

    Assert.areEqual(failing.id, kept[0]?.id);
    Assert.isTrue(kept.length === 1 && (kept[0]?.failure?.includes("teammate-gone") ?? false), kept[0]?.failure ?? "no failure");
    Assert.areEqual("First,Next,To the chat", await WaitingSendsTests.sentAsync(host, chat.id));
    Assert.areEqual(1, host.log.lines.filter(t => t.startsWith(`A waiting message in the chat ${chat.id} wasn't sent: `)).length,
      host.log.lines.join("\n"));
    Assert.areEqual(0, (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.length);
  }

  @TestMethod
  public async marksAMessageFromOutsideOnceAnEditIsFromOutsideAndKeepsTheMarkThroughAWindowsEditAndSendNow(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const release = WaitingSendsTests.holdFirst(host);
    await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "First"));
    await host.adapter.requested(1);
    const added = await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.paramsAsync(host, chat.id, "Second"), MessageDelivery.Queue));

    const own = await host.engine.editWaitingAsync(new WaitingMessageEditParams(added.id, await WaitingSendsTests.paramsAsync(host, chat.id, "Mine")));
    const outside = await host.engine.editWaitingAsync(new WaitingMessageEditParams(added.id, await WaitingSendsTests.paramsAsync(host, chat.id, "Changed")), true);
    const kept = await host.engine.editWaitingAsync(new WaitingMessageEditParams(added.id, await WaitingSendsTests.paramsAsync(host, chat.id, "Mine again")));
    const now = await host.engine.sendWaitingNowAsync(new WaitingMessageIdParams(added.id));
    release();
    await host.engine.waitForIdle();

    Assert.areEqual("false,false,true,true,true", [added.fromOutside, own.fromOutside, outside.fromOutside, kept.fromOutside, now.fromOutside].join(","));
  }

  @TestMethod
  public async keepsAMessageWhoseSendFailedUnreadablyWithAPlainReason(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.attachments.save = (): never => {
      throw new Error("The disk is full at /private/path.");
    };

    await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.paramsAsync(host, chat.id, "Hello"), MessageDelivery.Queue));
    await host.until("the failed send", async () => !Object.isNull((await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages[0]?.failure ?? null));

    Assert.areEqual("It couldn't be sent.", (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages[0]?.failure);
    Assert.areEqual(0, host.adapter.requests.length);
  }

  @TestMethod
  public async sendsWaitingMessagesKeptBeforeARestartInTheOrderAddedSkippingAnUnreadableOneAndKeepsThemWhileClosing(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const insertAsync = async (id: string, json: string): Promise<void> => {
      await host.context.database.connection.executeAsync(new SqlQuery("INSERT INTO waitingMessages (id, chatId, json, updatedAt) VALUES (?, ?, ?, 't')",
        [id, chat.id, json]));
    };
    const keepAsync = async (id: string, text: string, createdAt: string): Promise<void> => insertAsync(id,
      JSON.stringify(new WaitingMessage(id, MessageDelivery.Queue, await WaitingSendsTests.paramsAsync(host, chat.id, text), createdAt).toJson()));
    await insertAsync("waiting-0", "{");
    await keepAsync("waiting-2", "Second", "2026-11-03T00:00:02.000Z");
    await keepAsync("waiting-3", "First", "2026-11-03T00:00:01.000Z");
    await keepAsync("waiting-1", "Third", "2026-11-03T00:00:02.000Z");

    await host.engine.reconcileAsync();
    await host.adapter.requested(3);
    await host.engine.waitForIdle();
    await host.engine.shutdown();
    const closing = await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.paramsAsync(host, chat.id, "While closing"), MessageDelivery.Queue));

    Assert.areEqual("First,Second,Third", await WaitingSendsTests.sentAsync(host, chat.id));
    Assert.areEqual(1, host.log.lines.filter(t => t.startsWith("The waiting message waiting-0 couldn't be read, so it was skipped: ")).length,
      host.log.lines.join("\n"));
    Assert.areEqual(JSON.stringify([closing.id]), JSON.stringify((await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.map(t => t.id)));
    Assert.areEqual(3, host.adapter.requests.length);
  }

  @TestMethod
  public async queuesAnAtNameInAnOrganizationChatAsTextAndOnlyItsTeammateAnswersIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const builder = await WaitingSendsTests.placedTeammateAsync(host, "Builder");
    await WaitingSendsTests.placedTeammateAsync(host, "Reviewer");
    const chat = await WaitingSendsTests.organizationChatAsync(host, builder);
    const gate = Promise.withResolvers<void>();
    host.adapter.holdTurn = () => host.adapter.requests.length === 1 ? gate.promise : Promise.resolve();
    await host.engine.sendAsync(new MessageSendParams(chat.id, "First", null, null, [], [], builder.id));
    await host.adapter.requested(1);

    await host.engine.addWaitingAsync(new WaitingMessageAddParams(new MessageSendParams(chat.id, "Then hand it to @Reviewer.", null, null, [], [], builder.id),
      MessageDelivery.Queue));
    gate.resolve();
    await host.adapter.requested(2);
    await host.engine.waitForIdle();
    const messages = await host.messages.listAsync(new MessageListParams(chat.id, null));

    Assert.areEqual("First,Then hand it to @Reviewer.", messages.filter(t => t.author === MessageAuthor.User).map(t => t.details[0]?.text).join(","));
    Assert.areEqual(`${builder.id},${builder.id}`, messages.filter(t => t.author === MessageAuthor.Provider).map(t => t.teammateId).join(","));
  }

  @TestMethod
  public async storesAWaitingMessageWithIdsInAnOrganizationChatWithoutThemAndSteersItIntoTheChatsTeammateAsWritten(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const builder = await WaitingSendsTests.placedTeammateAsync(host, "Builder");
    const reviewer = await WaitingSendsTests.placedTeammateAsync(host, "Reviewer");
    const chat = await WaitingSendsTests.organizationChatAsync(host, builder);
    host.events.subscribe({ onEvent: () => ChangeSignal.notify() });
    const steers: TurnSteer[] = [];
    const gate = Promise.withResolvers<void>();
    host.adapter.holdTurn = () => {
      if (host.adapter.requests.length !== 1)
        return Promise.resolve();
      host.adapter.lastListener?.onSteerable?.(t => {
        steers.push(t);
        ChangeSignal.notify();
        return Promise.resolve(true);
      });
      return gate.promise;
    };
    const first = await host.engine.sendAsync(new MessageSendParams(chat.id, "First", null, null, [], [], builder.id));
    await host.adapter.requested(1);

    const added = await host.engine.addWaitingAsync(new WaitingMessageAddParams(new MessageSendParams(chat.id, "@Reviewer look too.", null, null, [],
      [reviewer.id], builder.id), MessageDelivery.Steer));
    await host.until("the steered message", async () => (await host.messages.listAsync(new MessageListParams(chat.id, null)))
      .some(t => t.details[0]?.text === "@Reviewer look too."));
    gate.resolve();
    await host.engine.waitForIdle();
    const messages = await host.messages.listAsync(new MessageListParams(chat.id, null));
    const steered = messages.find(t => t.details[0]?.text === "@Reviewer look too.");

    Assert.areEqual(0, added.message.mentionedTeammateIds.length);
    Assert.areEqual("@Reviewer look too.", steers.map(t => t.text).join("|"));
    Assert.areEqual(JSON.stringify({ [Resources.steeredIntoField]: first.replies[0]?.id }), JSON.stringify(steered?.details[0]?.payload ?? null));
    Assert.areEqual("", steered?.mentions.map(t => t.teammateId).join(",") ?? "missing");
    Assert.areEqual(1, host.adapter.requests.length);
    Assert.isFalse(messages.some(t => t.teammateId === reviewer.id));
  }

  @TestMethod
  public async saysWhichReplyEachSentWaitingMessageStartedUntilTheChatsRepliesHaveEnded(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const builder = await WaitingSendsTests.placedTeammateAsync(host, "Builder");
    const chat = await WaitingSendsTests.organizationChatAsync(host, builder);
    const told = new Map<string, string>();
    host.events.subscribe({ onEvent: event => {
      ChangeSignal.notify();
      if (event.name === EventName.WaitingMessagesChanged)
        for (const sent of WaitingMessagesPayload.fromJson(event.payload).sent)
          told.set(sent.id, sent.replyIds.join(","));
    } });
    const gates = [Promise.withResolvers<void>(), Promise.withResolvers<void>()];
    host.adapter.holdTurn = () => gates[host.adapter.requests.length - 1]?.promise ?? Promise.resolve();
    const send = (text: string): MessageSendParams => new MessageSendParams(chat.id, text, null, null, [], [], builder.id);
    await host.engine.sendAsync(send("First"));
    await host.adapter.requested(1);
    const added = [await host.engine.addWaitingAsync(new WaitingMessageAddParams(send("Second"), MessageDelivery.Queue)),
      await host.engine.addWaitingAsync(new WaitingMessageAddParams(send("Third"), MessageDelivery.Queue))];
    const before = (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).sent.length;

    gates[0]?.resolve();
    await host.adapter.requested(2);
    await host.until("the second message's reply", () => Promise.resolve(told.has(String(added[0]?.id))));
    const during = (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).sent;
    gates[1]?.resolve();
    await host.until("the third message's reply", () => Promise.resolve(told.has(String(added[1]?.id))));
    await host.engine.waitForIdle();
    const messages = await host.messages.listAsync(new MessageListParams(chat.id, null));
    const replyTo = (text: string): string => messages.find(t => t.inReplyTo === messages.find(u => u.details[0]?.text === text)?.id)?.id ?? "none";

    Assert.areEqual(0, before);
    Assert.areEqual(`${added[0]?.id} ${replyTo("Second")}`, during.filter(t => t.id === added[0]?.id).map(t => `${t.id} ${t.replyIds.join(",")}`).join("|"));
    Assert.areEqual([replyTo("Second"), replyTo("Third")].join("|"), added.map(t => told.get(t.id)).join("|"));
    Assert.areEqual(0, (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).sent.length);
  }

  @TestMethod
  public async saysTogetherWhichRepliesSeveralWaitingMessagesStartedInTheSameRunningReplies(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const provider = await host.createProviderAsync();
    const create = (name: string): Promise<Teammate> => host.teammates.createAsync(
      new TeammateCreateParams(name, null, provider.id, Harness.Provider, null, null));
    const [alice, bob, carol] = [await create("Alice"), await create("Bob"), await create("Carol")];
    const chat = await host.createChatAsync();
    WaitingSendsTests.notifyOnEvents(host);
    const queueAsync = (text: string, teammate: Teammate): Promise<WaitingMessage> => host.engine.addWaitingAsync(
      new WaitingMessageAddParams(new MessageSendParams(chat.id, text, null, null, [], [teammate.id]), MessageDelivery.Queue));
    const replyToAsync = async (text: string): Promise<Message | null> => {
      const messages = await host.messages.listAsync(new MessageListParams(chat.id, null));
      return messages.find(t => t.inReplyTo === messages.find(u => u.details[0]?.text === text)?.id) ?? null;
    };
    host.adapter.approvalAsk = new ApprovalAsk("run", ApprovalKind.Command, "command", "Run tests", null,
      [new ApprovalOption("accept", "Allow", ApprovalOutcome.Approved, ApprovalScope.Once)]);
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice go", null, null, [], [alice.id]));
    await host.until("Alice's ask", async () => (await host.approvals.listAsync(new ChatIdParams(chat.id))).length === 1);
    host.adapter.approvalAsk = null;

    const added = [await queueAsync("@Bob check", bob), await queueAsync("@Carol check", carol)];
    await host.until("both replies while Alice's ask waits", async () =>
      (await Promise.all([replyToAsync("@Bob check"), replyToAsync("@Carol check")])).every(t => t?.status === MessageStatus.Completed));
    const together = (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).sent;
    const [ask] = await host.approvals.listAsync(new ChatIdParams(chat.id));
    await host.engine.decideAsync(new ApprovalDecideParams(ask?.id ?? "", "accept"));
    await host.engine.waitForIdle();

    Assert.areEqual([`${added[0]?.id} ${(await replyToAsync("@Bob check"))?.id}`, `${added[1]?.id} ${(await replyToAsync("@Carol check"))?.id}`].join("|"),
      together.map(t => `${t.id} ${t.replyIds.join(",")}`).join("|"));
    Assert.areEqual(0, (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).sent.length);
  }

  @TestMethod
  @TestData(MessageDelivery.Queue)
  @TestData(MessageDelivery.Steer)
  @TestData(MessageDelivery.StopAndSend)
  public async sendsAMessageThatOnlyNamesTheTeammateOfAnOrganizationChatWhileItsReplyRuns(delivery: MessageDelivery): Promise<void> {
    await using host = await CoreHost.createAsync();
    const builder = await WaitingSendsTests.placedTeammateAsync(host, "Builder");
    const chat = await WaitingSendsTests.organizationChatAsync(host, builder);
    const gate = Promise.withResolvers<void>();
    host.adapter.holdTurn = () => host.adapter.requests.length === 1 ? gate.promise : Promise.resolve();
    await host.engine.sendAsync(new MessageSendParams(chat.id, "First", null, null, [], [], builder.id));
    await host.adapter.requested(1);

    const added = await host.engine.addWaitingAsync(
      new WaitingMessageAddParams(new MessageSendParams(chat.id, "@Builder hi", null, null, [], [builder.id]), delivery));
    const edited = delivery === MessageDelivery.Queue ? await host.engine.editWaitingAsync(new WaitingMessageEditParams(added.id,
      new MessageSendParams(chat.id, "@Builder hello", null, null, [], [builder.id]))) : added;
    gate.resolve();
    await host.adapter.requested(2);
    await host.engine.waitForIdle();
    const messages = await host.messages.listAsync(new MessageListParams(chat.id, null));

    Assert.areEqual(`${builder.id},${builder.id}`, [added, edited].map(t => t.message.responderTeammateId).join(","));
    Assert.areEqual(delivery === MessageDelivery.Queue ? "First,@Builder hello" : "First,@Builder hi",
      messages.filter(t => t.author === MessageAuthor.User).map(t => t.details[0]?.text).join(","));
    Assert.areEqual(`${builder.id},${builder.id}`, messages.filter(t => t.author === MessageAuthor.Provider).map(t => t.teammateId).join(","));
  }

  @TestMethod
  public async editsAWaitingMessageInAnOrganizationChatToOneWithIdsAndStoresAndSendsItWithoutThem(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const builder = await WaitingSendsTests.placedTeammateAsync(host, "Builder");
    const reviewer = await WaitingSendsTests.placedTeammateAsync(host, "Reviewer");
    const chat = await WaitingSendsTests.organizationChatAsync(host, builder);
    const gate = Promise.withResolvers<void>();
    host.adapter.holdTurn = () => host.adapter.requests.length === 1 ? gate.promise : Promise.resolve();
    await host.engine.sendAsync(new MessageSendParams(chat.id, "First", null, null, [], [], builder.id));
    await host.adapter.requested(1);
    const added = await host.engine.addWaitingAsync(new WaitingMessageAddParams(new MessageSendParams(chat.id, "Then", null, null, [], [], builder.id),
      MessageDelivery.Queue));

    const edited = await host.engine.editWaitingAsync(new WaitingMessageEditParams(added.id, new MessageSendParams(chat.id, "Then hand it to @Reviewer.",
      null, null, [], [reviewer.id], builder.id, null, false, ["f1"])));
    gate.resolve();
    await host.adapter.requested(2);
    await host.engine.waitForIdle();
    const messages = await host.messages.listAsync(new MessageListParams(chat.id, null));

    Assert.areEqual(0, edited.message.mentionedTeammateIds.length);
    Assert.areEqual("f1", edited.message.answeredFlagIds.join(","));
    Assert.areEqual("First:|Then hand it to @Reviewer.:", messages.filter(t => t.author === MessageAuthor.User)
      .map(t => `${t.details[0]?.text}:${t.mentions.map(u => u.teammateId).join(",")}`).join("|"));
    Assert.areEqual(`${builder.id},${builder.id}`, messages.filter(t => t.author === MessageAuthor.Provider).map(t => t.teammateId).join(","));
  }

  private static startAtCheck(host: CoreHost, check: number, startAsync: () => Promise<void>): void {
    const findOpenReplyAsync = host.messages.findOpenReplyAsync.bind(host.messages);
    let checks = 0;
    host.messages.findOpenReplyAsync = async (chatId, transaction) => {
      const open = await findOpenReplyAsync(chatId, transaction);
      if (Object.isUndefined(transaction) && ++checks === check)
        await startAsync();
      return open;
    };
  }

  private static meetReplyAtCheck(host: CoreHost, check: number, startAsync: () => Promise<void>, endAsync: () => Promise<void>): void {
    const findOpenReplyAsync = host.messages.findOpenReplyAsync.bind(host.messages);
    let checks = 0;
    host.messages.findOpenReplyAsync = async (chatId, transaction) => {
      const meets = Object.isUndefined(transaction) && ++checks === check;
      if (meets)
        await startAsync();
      const open = await findOpenReplyAsync(chatId, transaction);
      if (meets)
        await endAsync();
      return open;
    };
  }

  private static offerSteer(host: CoreHost, steer: (steer: TurnSteer) => Promise<boolean>): () => void {
    const gate = Promise.withResolvers<void>();
    WaitingSendsTests.notifyOnEvents(host);
    host.adapter.holdTurn = () => {
      if (host.adapter.requests.length !== 1)
        return Promise.resolve();
      host.adapter.lastListener?.onSteerable?.(t => {
        const answer = steer(t);
        ChangeSignal.notify();
        return answer;
      });
      return gate.promise;
    };
    return () => gate.resolve();
  }

  private static refuseInserts(host: CoreHost, text: string): () => void {
    const insertAsync = host.messages.insertAsync.bind(host.messages);
    let full = true;
    host.messages.insertAsync = async (message, transaction) => {
      if (full && message.details[0]?.text === text)
        throw new Error("The disk is full");
      await insertAsync(message, transaction);
    };
    return () => {
      full = false;
    };
  }

  private static async blockAsync(host: CoreHost, chats: readonly Chat[], queued: readonly string[]): Promise<FullDisk> {
    const gate = Promise.withResolvers<void>();
    host.adapter.holdTurn = () => gate.promise;
    for (const chat of chats)
      await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "First"));
    await host.adapter.requested(chats.length);
    for (const chat of chats)
      for (const text of queued)
        await host.engine.addWaitingAsync(new WaitingMessageAddParams(await WaitingSendsTests.paramsAsync(host, chat.id, text), MessageDelivery.Queue));
    const disk = new FullDisk(host, chats.length, () => host.context.database.connection.executeAsync(new SqlQuery(WaitingSendsTests.allowUpdates)));
    await WaitingSendsTests.refuseUpdatesAsync(host);
    gate.resolve();
    await host.engine.waitForIdle();
    return disk;
  }

  private static refuseUpdatesAsync(host: CoreHost, delivery: MessageDelivery | null = null): Promise<void> {
    return WaitingSendsTests.refuseUpdatesWhenAsync(host, Object.isNull(delivery) ? "" : ` WHEN NEW.json LIKE '%"delivery":"${delivery}"%'`);
  }

  private static refuseHandOverAsync(host: CoreHost): Promise<void> {
    return WaitingSendsTests.refuseUpdatesWhenAsync(host, ` WHEN instr(NEW.json, '${Resources.steerUncertain.replaceAll("'", "''")}') > 0`);
  }

  private static async refuseUpdatesWhenAsync(host: CoreHost, limit: string): Promise<void> {
    await host.context.database.connection.executeAsync(new SqlQuery(
      `CREATE TEMP TRIGGER refused BEFORE UPDATE ON main.waitingMessages${limit} BEGIN SELECT RAISE(ABORT, 'the disk is full'); END`));
  }

  private static async cardsAsync(host: CoreHost, chatId: string): Promise<readonly Approval[]> {
    const replies = (await host.messages.listAsync(new MessageListParams(chatId, null))).filter(t => t.author === MessageAuthor.Provider);
    return (await Promise.all(replies.map(t => host.approvals.listPendingAsync(t.id)))).flat();
  }

  private static lastGoing(host: CoreHost): string {
    return host.listener.events.filter(t => t.name === EventName.WaitingMessagesChanged).slice(-1)
      .flatMap(t => WaitingMessagesPayload.fromJson(t.payload).messages).map(t => t.isGoing).join();
  }

  private static notifyOnEvents(host: CoreHost): void {
    host.events.subscribe({ onEvent: () => ChangeSignal.notify() });
  }

  private static async askedAsync(host: CoreHost, chat: Chat): Promise<Approval> {
    await host.teammates.createAsync(new TeammateCreateParams("Bob", null, (await host.createProviderAsync()).id, Harness.Provider, null, null));
    host.adapter.questionPosts = [WaitingSendsTests.question()];
    await host.engine.sendAsync(await WaitingSendsTests.paramsAsync(host, chat.id, "Ask me"));
    await host.engine.waitForIdle();
    host.adapter.questionPosts = [];
    return Listed.at(await host.approvals.listAsync(new ChatIdParams(chat.id)), 0);
  }

  private static question(): QuestionAsk {
    return new QuestionAsk("msg-1", "request_user_input_async",
      [new ApprovalQuestion("0", "", "Which platform?", [new QuestionOption("Web", "")], false, true, false)]);
  }

  private static async paramsAsync(host: CoreHost, chatId: string, text: string): Promise<MessageSendParams> {
    return await host.askAsync(new MessageSendParams(chatId, text, null, null), new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id);
  }

  private static waitingFolders(host: CoreHost, chatId: string): readonly string[] {
    const folder = join(host.directory.path, "attachments", "waiting-files", chatId);
    return existsSync(folder) ? readdirSync(folder).sort() : [];
  }

  private static async withFileAsync(host: CoreHost, chatId: string, text: string, attachment: MessageAttachment): Promise<MessageSendParams> {
    return await host.askAsync(new MessageSendParams(chatId, text, null, null, [new AttachmentInput(attachment.name, attachment.mediaType, null, attachment.path)]),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id);
  }

  private static async sentAsync(host: CoreHost, chatId: string): Promise<string> {
    return (await host.messages.listAsync(new MessageListParams(chatId, null))).filter(t => t.author === MessageAuthor.User).map(t => t.details[0]?.text).join(",");
  }

  private static holdFirst(host: CoreHost): () => void {
    const gate = Promise.withResolvers<void>();
    host.adapter.holdTurn = () => host.adapter.requests.length === 1 ? gate.promise : Promise.resolve();
    return () => gate.resolve();
  }

  private static holdFirstUntilStopped(host: CoreHost, request: number = 1): void {
    host.adapter.holdTurn = (_, signal) => host.adapter.requests.length !== request || signal.aborted ? Promise.resolve()
      : new Promise<void>(resolve => signal.addEventListener("abort", () => resolve(), { once: true }));
  }

  private static async placedTeammateAsync(host: CoreHost, name: string): Promise<Teammate> {
    const teammate = await host.teammates.createAsync(new TeammateCreateParams(name, null, (await host.providerOfAsync()).id, Harness.Provider, null, null));
    await host.organization.placeAsync(new TeammatePlaceParams(Resources.defaultOrganizationId, teammate.id, OrganizationParent.person, 0));
    return teammate;
  }

  private static async organizationChatAsync(host: CoreHost, teammate: Teammate): Promise<Chat> {
    return await host.engine.openOrganizationChatAsync(new OrganizationChat(Resources.defaultOrganizationId, teammate.id));
  }
}
