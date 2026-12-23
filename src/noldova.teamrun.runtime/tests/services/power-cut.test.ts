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
import { ApprovalsService, ChatsService, type DatabaseContext, MessagesService } from "@noldova/teamrun.core";
import { ApprovalDecideParams, ApprovalStatus, ChatRenameParams, MessageListParams, MessageSendParams } from "@noldova/teamrun.protocol";

import { RunningReplyScene } from "../fixtures/running-reply-scene.fixture.js";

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
  public async asksTheWindowsToReadAgainWhenAMessageIsStoredButTheDiskFailed(): Promise<void> {
    await using scene = await RunningReplyScene.startAsync();
    const send = new MessageSendParams(scene.otherChatId, "@Alice what I sent", null, null, [], [scene.teammateId]);

    scene.database.backgroundSaves.isFailing = true;
    const failure = await Assert.throwsAsync(() => scene.callAsync("teamrun.messageSend", send.toJson()), Error);
    const asked = scene.countPublished("teamrun.stateResyncRequested");
    const shown = JSON.stringify(await scene.callAsync("teamrun.messageList", new MessageListParams(scene.otherChatId, null).toJson()));
    scene.database.backgroundSaves.isFailing = false;

    Assert.areEqual("The disk failed.", failure.message);
    Assert.isTrue(asked > 0);
    Assert.isTrue(shown.includes(send.text), shown);
  }

  private static async actAsync(scene: RunningReplyScene, method: string, payload: JsonValue, hasEffect: () => boolean): Promise<boolean> {
    const disk = scene.database.backgroundSaves;
    let isDone = false;
    disk.hold();
    const act = scene.callAsync(method, payload).then(() => {
      isDone = true;
    });
    await disk.whenWaitedForAsync();
    await scene.streamAsync(PowerCutTests.EARLIER);
    const wasPending = !isDone && !hasEffect();
    disk.release();
    await act;
    return wasPending;
  }

  private static async cutAsync<T>(scene: RunningReplyScene, read: (context: DatabaseContext) => Promise<T>): Promise<T> {
    scene.database.backgroundSaves.hold();
    await scene.streamAsync(PowerCutTests.LAST);
    const shown = await scene.readReplyAsync();
    const [reply, kept] = await scene.database.readAfterCutAsync<[string, T]>(async t =>
      [JSON.stringify(await new MessagesService(t).listAsync(new MessageListParams(scene.chatId, null))), await read(t)]);

    Assert.isTrue(shown.includes(PowerCutTests.LAST), shown);
    Assert.isTrue(reply.includes(PowerCutTests.EARLIER), reply);
    Assert.isFalse(reply.includes(PowerCutTests.LAST), reply);
    return kept;
  }
}
