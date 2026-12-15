/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ApprovalStatus, ChatRenameParams, ChatRewoundPayload, Event, EventName } from "@noldova/teamrun.protocol";
import { Resources } from "@noldova/teamrun.runtime";

import { WaitingScene } from "../fixtures/waiting-scene.fixture.js";

@TestClass
export class WaitingAnswersTests {
  @TestMethod
  public async listsEachWaitingReplyOnceWithTheCommandThatOpensItsChatAndLeavesItOutOfTheRunningCount(): Promise<void> {
    await using scene = new WaitingScene();
    const chat = await scene.replyAsync("m1", "Release notes", "Ada");
    await scene.replyAsync("m2", "Maps", null);
    scene.work.onEvent();
    const countedBefore = scene.context.countedWork.length;

    await scene.approvals.insertAsync(scene.approval("a1", "m1"));
    await scene.approvals.insertAsync(scene.approval("a2", "m1"));
    await scene.answers.refresh();
    const first = scene.titles;
    const open = scene.context.waiting[0]?.open;
    const countedFirst = scene.context.countedWork.length;
    await scene.approvals.insertAsync(scene.approval("a3", "m2"));
    await scene.answers.refresh();
    const second = scene.titles;
    const countedSecond = scene.context.countedWork.length;
    await scene.approvals.updateAsync(scene.approval("a1", "m1", ApprovalStatus.Approved));
    await scene.answers.refresh();
    const stillAsked = scene.titles;
    await scene.approvals.updateAsync(scene.approval("a2", "m1", ApprovalStatus.Approved));
    await scene.answers.refresh();

    Assert.areEqual("Ada waits for you in Release notes", first);
    Assert.areEqual(`teamrun.openChat ${JSON.stringify({ chatId: chat.id })}`, `${open?.name.toString()} ${JSON.stringify(open?.commandArguments)}`);
    Assert.areEqual("Ada waits for you in Release notes|A teammate waits for you in Maps", second);
    Assert.areEqual(second, stillAsked);
    Assert.areEqual("A teammate waits for you in Maps", scene.titles);
    Assert.areEqual("2,1,0,1", [countedBefore, countedFirst, countedSecond, scene.context.countedWork.length].join());
    Assert.areEqual("Ada is replying.,Claude is replying.", [...scene.context.openWork].sort().join());
  }

  @TestMethod
  public async readsAgainAfterAnAnswerEventButNoOtherAndOnceMoreForAChangeSaidDuringARead(): Promise<void> {
    await using scene = new WaitingScene();
    await scene.replyAsync("m1", "Release notes", "Ada");
    const list = scene.approvals.listPendingAllAsync.bind(scene.approvals);
    let reads = 0;
    scene.approvals.listPendingAllAsync = () => {
      reads++;
      return list();
    };

    scene.answers.onEvent(new Event(EventName.MessageCreated, null));
    scene.answers.onEvent(new Event(EventName.StateInvalidated, null));
    const readsAfterOther = reads;
    scene.answers.onEvent(new Event(EventName.ApprovalCreated, null));
    const readsAfterAnswer = reads;
    await Promise.all([scene.answers.refresh(), scene.answers.refresh()]);

    Assert.areEqual("0,1,2", [readsAfterOther, readsAfterAnswer, reads].join());
  }

  @TestMethod
  public async showsAChatsNewNameOnceItIsRenamedAndKeepsTheOldestFirst(): Promise<void> {
    await using scene = new WaitingScene();
    const notes = await scene.replyAsync("m1", "Release notes", "Ada");
    const maps = await scene.replyAsync("m2", "Maps", "Bo");
    await scene.approvals.insertAsync(scene.approval("a1", "m1"));
    await scene.approvals.insertAsync(scene.approval("a2", "m2"));
    await scene.answers.refresh();
    await scene.chats.renameAsync(new ChatRenameParams(notes.id, "Version 2"));
    const findChat = scene.chats.findAsync.bind(scene.chats);
    const read: string[] = [];
    scene.chats.findAsync = (id, transaction) => {
      read.push(id);
      return findChat(id, transaction);
    };

    scene.answers.onEvent(new Event(EventName.StateInvalidated, null));
    const readForTheRename = read.join();
    await scene.answers.refresh();
    const first = scene.titles;
    await scene.chats.renameAsync(new ChatRenameParams(maps.id, "Offline maps"));
    await scene.answers.refresh();

    Assert.areEqual(notes.id, readForTheRename);
    Assert.areEqual("Ada waits for you in Version 2|Bo waits for you in Maps", first);
    Assert.areEqual("Ada waits for you in Version 2|Bo waits for you in Offline maps", scene.titles);
  }

  @TestMethod
  public async keepsTheReplyThatHasWaitedLongestFirstWhileItAsksAgainAndWhenAChatIsRenamed(): Promise<void> {
    await using scene = new WaitingScene();
    await scene.replyAsync("m1", "Release notes", "Ada");
    const maps = await scene.replyAsync("m2", "Maps", "Bo");
    await scene.approvals.insertAsync(scene.approval("a1", "m1"));
    await scene.approvals.insertAsync(scene.approval("b1", "m2"));
    await scene.approvals.insertAsync(scene.approval("a2", "m1"));
    await scene.answers.refresh();

    await scene.approvals.updateAsync(scene.approval("a1", "m1", ApprovalStatus.Approved));
    await scene.answers.refresh();
    const answered = scene.titles;
    await scene.chats.renameAsync(new ChatRenameParams(maps.id, "Offline maps"));
    await scene.answers.refresh();

    Assert.areEqual("Ada waits for you in Release notes|Bo waits for you in Maps", answered);
    Assert.areEqual("Ada waits for you in Release notes|Bo waits for you in Offline maps", scene.titles);
  }

  @TestMethod
  public async dropsAReplyThatARewindOfItsChatRemoved(): Promise<void> {
    await using scene = new WaitingScene();
    const notes = await scene.replyAsync("m1", "Release notes", "Ada");
    await scene.replyAsync("m2", "Maps", "Bo");
    await scene.approvals.insertAsync(scene.approval("a1", "m1"));
    await scene.approvals.insertAsync(scene.approval("a2", "m2"));
    await scene.answers.refresh();
    const listed = scene.titles;
    await scene.chats.removeFromAsync(notes.id, 0);
    const ended = scene.context.whenWaitingEnds();

    scene.answers.onEvent(new Event(EventName.ChatRewound, new ChatRewoundPayload(notes.id, 0).toJson()));
    scene.answers.onEvent(new Event(EventName.StateInvalidated, null));
    await ended;
    await scene.answers.refresh();

    Assert.areEqual("Ada waits for you in Release notes|Bo waits for you in Maps", listed);
    Assert.areEqual("Bo waits for you in Maps", scene.titles);
  }

  @TestMethod
  public async listsNoReplyWhoseMessageOrChatIsGone(): Promise<void> {
    await using scene = new WaitingScene();
    await scene.replyAsync("m1", "Release notes", "Ada");
    await scene.replyAsync("m2", "Maps", "Bo");
    const findMessage = scene.messages.findAsync.bind(scene.messages);
    scene.approvals.listPendingAllAsync = () => Promise.resolve([scene.approval("a1", "m1"), scene.approval("a2", "m2")]);
    scene.messages.findAsync = id => id === "m1" ? Promise.resolve(null) : findMessage(id);
    scene.chats.findAsync = () => Promise.resolve(null);

    await scene.answers.refresh();

    Assert.areEqual(0, scene.context.waiting.length);
  }

  @TestMethod
  public async logsAReadThatFailsAndKeepsTheList(): Promise<void> {
    await using scene = new WaitingScene();
    await scene.replyAsync("m1", "Release notes", "Ada");
    await scene.approvals.insertAsync(scene.approval("a1", "m1"));
    await scene.answers.refresh();

    scene.approvals.listPendingAllAsync = () => Promise.reject(new Error("The database is closed."));
    await scene.answers.refresh();

    Assert.areEqual("Ada waits for you in Release notes", scene.titles);
    Assert.isTrue(scene.context.lines.includes(Resources.formatWaitingAnswersUnread("Error")), scene.context.lines.join("\n"));
  }

  @TestMethod
  public async emptiesTheListWhenDisposedAndListsNothingFromAReadUnderWay(): Promise<void> {
    await using scene = new WaitingScene();
    await scene.replyAsync("m1", "Release notes", "Ada");
    await scene.replyAsync("m2", "Maps", "Bo");
    await scene.approvals.insertAsync(scene.approval("a1", "m1"));
    await scene.answers.refresh();
    const listed = scene.titles;
    await scene.approvals.insertAsync(scene.approval("a2", "m2"));
    const find = scene.chats.findAsync.bind(scene.chats);
    scene.chats.findAsync = id => {
      scene.answers[Symbol.dispose]();
      return find(id);
    };

    await scene.answers.refresh();
    await scene.answers.refresh();

    Assert.areEqual("Ada waits for you in Release notes", listed);
    Assert.areEqual(0, scene.context.waiting.length);
  }
}
