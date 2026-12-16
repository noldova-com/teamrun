/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ApprovalStatus, ChatRenameParams, Event, EventName } from "@noldova/teamrun.protocol";

import { WaitingScene } from "../fixtures/waiting-scene.fixture.js";

@TestClass
export class WaitingReplyTests {
  @TestMethod
  public async readsOnlyTheChatAgainWhenTheStateChangesAndNeverTheReplysDetailsWhileItWaits(): Promise<void> {
    await using scene = new WaitingScene();
    const notes = await scene.replyAsync("m1", "Release notes", "Ada");
    const read: string[] = [];
    const findMessage = scene.messages.findAsync.bind(scene.messages);
    const findChat = scene.chats.findAsync.bind(scene.chats);
    const listPending = scene.approvals.listPendingAllAsync.bind(scene.approvals);
    scene.messages.findAsync = id => {
      read.push("reply");
      return findMessage(id);
    };
    scene.chats.findAsync = (id, transaction) => {
      read.push("chat");
      return findChat(id, transaction);
    };
    scene.approvals.listPendingAllAsync = () => {
      read.push("approvals");
      return listPending();
    };

    await scene.approvals.insertAsync(scene.approval("a1", "m1"));
    await scene.answers.refresh();
    const readFirst = read.splice(0).join();
    await scene.chats.renameAsync(new ChatRenameParams(notes.id, "Version 2"));
    read.splice(0);
    scene.answers.onEvent(new Event(EventName.StateInvalidated, null));
    const readForTheRename = read.splice(0).join();
    await scene.answers.refresh();
    const readAfterIt = read.splice(0).join();
    const renamed = scene.titles;
    await scene.approvals.updateAsync(scene.approval("a1", "m1", ApprovalStatus.Approved));
    await scene.answers.refresh();
    await scene.approvals.insertAsync(scene.approval("a2", "m1"));
    await scene.answers.refresh();

    Assert.areEqual("approvals,reply,chat", readFirst);
    Assert.areEqual("chat", readForTheRename);
    Assert.areEqual("approvals,chat", readAfterIt);
    Assert.areEqual("Ada waits for you in Version 2", renamed);
    Assert.areEqual("approvals,approvals,reply,chat", read.join());
    Assert.areEqual(renamed, scene.titles);
  }
}
