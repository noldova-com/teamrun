/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { MethodFailureException } from "@noldova/desktop.runtime";
import { ApprovalsService, ChatsService, type DatabaseContext, MessagesService, Resources as CoreResources, SaveUnfinishedException } from "@noldova/teamrun.core";
import { ApprovalDecideParams, ApprovalStatus, ChatCreateParams, ChatIdParams, ChatRenameParams, MessageDelivery, MessageListParams, MessageSendParams, WaitingMessageAddParams } from "@noldova/teamrun.protocol";
import { Resources } from "@noldova/teamrun.runtime";

import { BoundedWait } from "../fixtures/bounded-wait.fixture.js";
import { IdentifiedResult } from "../fixtures/identified-result.fixture.js";
import { RunningReplyScene } from "../fixtures/running-reply-scene.fixture.js";

class KeptAfterCut<T> {
  public readonly reply: string;
  public readonly kept: T;

  public constructor(reply: string, kept: T) {
    this.reply = reply;
    this.kept = kept;
  }
}

@TestClass
export class PowerCutTests {
  private static readonly EARLIER: string = "Streamed while the disk was busy.";
  private static readonly LAST: string = "Streamed just before the power went.";

  @TestMethod
  public async keepsWhatThePersonSentThoughTheRunningReplyLosesItsLastMoments(): Promise<void> {
    await using scene = await RunningReplyScene.startAsync();
    const next = scene.adapter.nextTurnAsync();
    const send = new MessageSendParams(scene.otherChatId, "@Alice what I sent", null, null, [], [scene.teammateId]);

    const wasPending = await PowerCutTests.actAsync(scene, "teamrun.messageSend", send.toJson(), () => scene.adapter.turns > 1);
    await next;
    const kept = JSON.stringify(await PowerCutTests.cutAsync(scene, t => new MessagesService(t).listAsync(new MessageListParams(scene.otherChatId, null))));

    Assert.isTrue(wasPending);
    Assert.isTrue(kept.includes(send.text), kept);
  }

  @TestMethod
  public async keepsWhatThePersonAnsweredThoughTheRunningReplyLosesItsLastMoments(): Promise<void> {
    await using scene = await RunningReplyScene.startAsync();
    let isTold = false;
    const answer = scene.askAsync().then(t => {
      isTold = true;
      return t;
    });
    const approvalId = await scene.nextApprovalAsync();

    const wasPending = await PowerCutTests.actAsync(scene, "teamrun.approvalDecide", new ApprovalDecideParams(approvalId, "allow").toJson(), () => isTold);
    const given = await answer;
    const kept = await PowerCutTests.cutAsync(scene, t => new ApprovalsService(t).findAsync(approvalId));

    Assert.isTrue(wasPending);
    Assert.areEqual("allow", given);
    Assert.areEqual(ApprovalStatus.Approved, kept?.status);
  }

  @TestMethod
  public async keepsWhatThePersonChangedThoughTheRunningReplyLosesItsLastMoments(): Promise<void> {
    await using scene = await RunningReplyScene.startAsync();
    const change = new ChatRenameParams(scene.chatId, "What I changed");

    const wasPending = await PowerCutTests.actAsync(scene, "teamrun.chatRename", change.toJson(), () => false);
    const kept = await PowerCutTests.cutAsync(scene, t => new ChatsService(t).findAsync(scene.chatId));

    Assert.isTrue(wasPending);
    Assert.areEqual(change.title, kept?.title);
  }

  @TestMethod
  public async opensANewTeammatesChatWhileTheDiskFailsAndGivesTheProviderItsFirstMessageOnlyOnceAllAreSaved(): Promise<void> {
    await using scene = await RunningReplyScene.startAsync();
    const disk = scene.database.backgroundSaves;
    disk.hold();
    disk.isFailing = true;
    const idOfAsync = async (method: string, payload: JsonValue): Promise<string> =>
      IdentifiedResult.fromJson(await BoundedWait.endAsync(scene.callAsync(method, payload))).id;

    const teammate = await idOfAsync("teamrun.teammateCreate", scene.teammateParams("Grace").toJson());
    const chat = await idOfAsync("teamrun.chatCreate", new ChatCreateParams(null, "A first chat", teammate).toJson());
    await scene.waitLongAsync();
    const told = scene.shownNotices();
    const next = scene.adapter.nextTurnAsync();
    const send = new MessageSendParams(chat, "@Grace what I sent first", null, null, [], [teammate]);
    const sending = scene.callAsync("teamrun.messageSend", send.toJson());
    await scene.waitLongAsync();
    const early = scene.adapter.turns;
    disk.release();
    disk.isFailing = false;
    await scene.waitLongAsync();
    await BoundedWait.endAsync(sending);
    await BoundedWait.endAsync(next);
    disk.hold();
    const kept = await scene.database.readAfterCutAsync(async t =>
      new KeptAfterCut(JSON.stringify(await new MessagesService(t).listAsync(new MessageListParams(chat, null))), await new ChatsService(t).listMembersAsync(new ChatIdParams(chat))));

    Assert.areEqual("teamrun.diskWaiting", told);
    Assert.areEqual(1, early);
    Assert.areEqual(2, scene.adapter.turns);
    Assert.areEqual(String.empty, scene.shownNotices());
    Assert.isTrue(kept.reply.includes(send.text), kept.reply);
    Assert.areEqual(teammate, kept.kept.map(t => t.teammateId).join());
  }

  @TestMethod
  public async takesBackAMessageThatWaitsForAFailingDiskWhenItsChatIsStoppedAndNeverSendsItLater(): Promise<void> {
    await using scene = await RunningReplyScene.startAsync();
    const send = new MessageSendParams(scene.otherChatId, "@Alice what I sent", null, null, [], [scene.teammateId]);
    const disk = scene.database.backgroundSaves;
    disk.hold();
    disk.isFailing = true;
    const refused = Assert.throwsAsync(() => scene.callAsync("teamrun.messageSend", send.toJson()), Error);
    await BoundedWait.endAsync(disk.whenWaitedForAsync());
    await scene.waitLongAsync();
    const told = scene.shownNotices();

    const stopped = JSON.stringify(await BoundedWait.endAsync(scene.callAsync("teamrun.chatCancel", new ChatIdParams(scene.otherChatId).toJson())));
    const refusal = await BoundedWait.endAsync(refused);
    disk.release();
    disk.isFailing = false;
    await scene.waitLongAsync();
    const shown = JSON.stringify(await scene.callAsync("teamrun.messageList", new MessageListParams(scene.otherChatId, null).toJson()));

    Assert.areEqual("teamrun.diskWaiting", told);
    Assert.areEqual("[]", stopped);
    Assert.areEqual(CoreResources.messageTakenBack, refusal.message);
    Assert.areEqual("[]", shown);
    Assert.areEqual(1, scene.countPublished("teamrun.stateResyncRequested"));
    Assert.areEqual(String.empty, scene.shownNotices());
    Assert.areEqual(1, scene.adapter.turns);
  }

  @TestMethod
  public async tellsThatAQueuedMessageItTookBackMayStillBeSentUntilAFailingDiskHasItsReturn(): Promise<void> {
    await using scene = await RunningReplyScene.startAsync();
    const send = new MessageSendParams(scene.otherChatId, "@Alice what I queued", null, null, [], [scene.teammateId]);
    const disk = scene.database.backgroundSaves;
    const listAsync = async (): Promise<string> => JSON.stringify(await scene.callAsync("teamrun.waitingMessageList", new ChatIdParams(scene.otherChatId).toJson()));
    disk.hold();
    const adding = scene.callAsync("teamrun.waitingMessageAdd", new WaitingMessageAddParams(send, MessageDelivery.Queue).toJson());
    await BoundedWait.endAsync(disk.whenWaitedForAsync());
    disk.release();
    disk.hold();
    disk.isFailing = true;
    await BoundedWait.endAsync(adding);
    await BoundedWait.endAsync(disk.whenWaitedForAsync());
    await scene.waitLongAsync();
    const waiting = scene.shownNoticeTexts();

    await BoundedWait.endAsync(scene.callAsync("teamrun.chatCancel", new ChatIdParams(scene.otherChatId).toJson()));
    await scene.waitLongAsync();
    const stopped = scene.shownNoticeTexts();
    disk.release();
    disk.isFailing = false;
    await scene.waitLongAsync();
    const returned = await listAsync();

    Assert.areEqual(Resources.diskWaitText, waiting);
    Assert.areEqual(Resources.diskWaitReturnText, stopped);
    Assert.areEqual(String.empty, scene.shownNoticeTexts());
    Assert.isTrue(returned.includes("what I queued"));
    Assert.isTrue(returned.includes(JSON.stringify(CoreResources.messageTakenBack)));
    Assert.areEqual(1, scene.adapter.turns);
  }

  @TestMethod
  public async sendsNothingThatWaitedForAFailingDiskWhenTeamRunCloses(): Promise<void> {
    await using scene = await RunningReplyScene.startAsync();
    const send = new MessageSendParams(scene.otherChatId, "@Alice what I sent", null, null, [], [scene.teammateId]);
    const disk = scene.database.backgroundSaves;
    disk.hold();
    disk.isFailing = true;
    const refused = Assert.throwsAsync(() => scene.callAsync("teamrun.messageSend", send.toJson()), MethodFailureException);
    await BoundedWait.endAsync(disk.whenWaitedForAsync());
    await scene.retryDiskAsync();

    const closing = Assert.throwsAsync(() => scene.closeAsync(), SaveUnfinishedException);
    const refusal = await BoundedWait.endAsync(refused);
    const failure = await BoundedWait.endAsync(closing);

    Assert.areEqual(failure.message, refusal.message);
    Assert.areEqual(1, scene.adapter.turns);
  }

  @TestMethod
  public async givesTheProviderAnAnswerOnceAFailedDiskWorksAgain(): Promise<void> {
    await using scene = await RunningReplyScene.startAsync();
    let isTold = false;
    const answer = scene.askAsync().then(t => {
      isTold = true;
      return t;
    });
    const approvalId = await scene.nextApprovalAsync();
    const disk = scene.database.backgroundSaves;
    disk.hold();
    disk.isFailing = true;

    const decided = scene.callAsync("teamrun.approvalDecide", new ApprovalDecideParams(approvalId, "allow").toJson());
    await BoundedWait.endAsync(disk.whenWaitedForAsync());
    await scene.retryDiskAsync();
    const early = isTold;
    disk.release();
    disk.isFailing = false;
    await scene.waitLongAsync();
    await BoundedWait.endAsync(decided);

    Assert.isFalse(early);
    Assert.areEqual("allow", await BoundedWait.endAsync(answer));
  }

  private static async actAsync(scene: RunningReplyScene, method: string, payload: JsonValue, hasEffect: () => boolean): Promise<boolean> {
    const disk = scene.database.backgroundSaves;
    let isDone = false;
    disk.hold();
    const act = scene.callAsync(method, payload).then(() => {
      isDone = true;
    });
    let wasPending = false;
    try {
      await BoundedWait.endAsync(disk.whenWaitedForAsync());
      await BoundedWait.endAsync(scene.streamAsync(PowerCutTests.EARLIER));
      wasPending = !isDone && !hasEffect();
    }
    finally {
      disk.release();
    }
    await BoundedWait.endAsync(act);
    return wasPending;
  }

  private static async cutAsync<T>(scene: RunningReplyScene, read: (context: DatabaseContext) => Promise<T>): Promise<T> {
    scene.database.backgroundSaves.hold();
    await BoundedWait.endAsync(scene.streamAsync(PowerCutTests.LAST));
    const shown = await BoundedWait.endAsync(scene.readReplyAsync());
    const { reply, kept } = await scene.database.readAfterCutAsync(async t =>
      new KeptAfterCut(JSON.stringify(await new MessagesService(t).listAsync(new MessageListParams(scene.chatId, null))), await read(t)));

    Assert.isTrue(shown.includes(PowerCutTests.LAST), shown);
    Assert.isTrue(reply.includes(PowerCutTests.EARLIER), reply);
    Assert.isFalse(reply.includes(PowerCutTests.LAST), reply);
    return kept;
  }
}
