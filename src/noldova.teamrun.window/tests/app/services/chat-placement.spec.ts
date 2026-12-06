/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { ChatFolderAttachParams, Conversation, ConversationIdParams, ConversationMoveParams, MethodName, ProjectOpenParams } from "@noldova/teamrun.protocol";
import { DialogService } from "@noldova/ui.components.angular";

import { ChatPlacement } from "../../../src/app/services/chat-placement";
import { ChatStoreService } from "../../../src/app/services/chat-store.service";
import { Resources } from "../../../src/resources";
import { ConfirmDialogPart } from "../../fixtures/confirm-dialog-part.fixture";
import type { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { Wait } from "../../fixtures/wait.fixture";

describe("ChatPlacement", () => {
  const loose = new Conversation("c1", null, "First", SampleData.timestamp, SampleData.timestamp);
  let context: FakeWindowPartContext;
  let placement: ChatPlacement;
  let files: number | null;

  beforeEach(async () => {
    files = 0;
    context = SampleData.createContext()
      .answer(MethodName.ConversationFolderCount, () => files)
      .answer(MethodName.ConversationMove, t => SampleData.conversation.withProjectId(ConversationMoveParams.fromJson(t).projectId, SampleData.timestamp).toJson())
      .answer(MethodName.ProjectOpen, () => SampleData.otherProject.toJson())
      .answer(MethodName.ChatFolderAttach, t => SampleData.conversation.withAttachedFolder(ChatFolderAttachParams.fromJson(t).folder, SampleData.timestamp).toJson())
      .answer(MethodName.ChatFolderDetach, () => SampleData.conversation.toJson())
      .answer(MethodName.ChatFolderAdd, t => SampleData.conversation.withExtraFolders([ChatFolderAttachParams.fromJson(t).folder], SampleData.timestamp).toJson())
      .answer(MethodName.ChatFolderRemove, () => SampleData.conversation.toJson());
    TestBed.configureTestingModule({});
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    placement = new ChatPlacement(context, store, TestBed.inject(DialogService));
  });

  afterEach(async () => {
    await ConfirmDialogPart.closedAsync();
    ChatStoreService.release(context);
  });

  it("moves a chat that has a project into another without counting or asking", async () => {
    await placement.moveToProject(SampleData.conversation, SampleData.otherProject);

    expect([context.count(MethodName.ConversationFolderCount), ConversationMoveParams.fromJson(context.parametersOf(MethodName.ConversationMove)),
      ConfirmDialogPart.isOpen]).toEqual([0, new ConversationMoveParams("c1", "p2"), false]);
  });

  it("asks before moving a loose chat with files, naming the count and project, and moves once confirmed", async () => {
    files = 3;
    const moving = placement.moveToProject(loose, SampleData.otherProject);
    const dialog = await ConfirmDialogPart.openedAsync();
    const asked = [dialog.title, dialog.text.includes(Resources.formatMoveText(3, "other")), dialog.confirmLabel, dialog.isOpenedOnCancel,
      context.count(MethodName.ConversationMove)];

    await moving;
    await ConfirmDialogPart.answerAsync(true);
    await Wait.until(() => expect(context.count(MethodName.ConversationMove)).toBe(1));

    expect(asked).toEqual([Resources.moveTitle, true, Resources.moveConfirmLabel, true, 0]);
  });

  it("leaves a loose chat where it is when the move is declined, or when its files can't be counted", async () => {
    files = 2;
    await placement.moveToProject(loose, SampleData.otherProject);
    await ConfirmDialogPart.openedAsync();
    await ConfirmDialogPart.answerAsync(false);
    context.fail(MethodName.ConversationFolderCount, "Not readable");

    await placement.moveToProject(loose, SampleData.otherProject);

    expect([context.count(MethodName.ConversationMove), ConfirmDialogPart.isOpen]).toEqual([0, false]);
  });

  it("opens a chosen folder as a project and moves the chat there, and does nothing when no folder is chosen", async () => {
    await placement.moveToFolder(SampleData.conversation);
    const unchosen = [context.count(MethodName.ProjectOpen), context.count(MethodName.ConversationMove)];
    context.chosenFolder = "D:\\other";

    await placement.moveToFolder(SampleData.conversation);

    expect([unchosen, ProjectOpenParams.fromJson(context.parametersOf(MethodName.ProjectOpen)).rootPath,
      ConversationMoveParams.fromJson(context.parametersOf(MethodName.ConversationMove))]).toEqual([[0, 0], "D:\\other", new ConversationMoveParams("c1", "p2")]);
  });

  it("leaves the chat where it is when the chosen folder can't be opened as a project", async () => {
    context.chosenFolder = "D:\\other";
    context.fail(MethodName.ProjectOpen, "Not a folder");

    await placement.moveToFolder(SampleData.conversation);

    expect([context.count(MethodName.ProjectOpen), context.count(MethodName.ConversationMove)]).toEqual([1, 0]);
  });

  it("attaches a chosen folder at once to a chat with none, and asks before replacing one", async () => {
    context.chosenFolder = "D:\\docs";
    await placement.attachFolder(SampleData.conversation);
    const first = ChatFolderAttachParams.fromJson(context.parametersOf(MethodName.ChatFolderAttach));

    await placement.attachFolder(SampleData.conversation.withAttachedFolder("D:\\old", SampleData.timestamp));
    const dialog = await ConfirmDialogPart.openedAsync();
    const asked = [dialog.title, dialog.text.includes(Resources.formatReplaceFolderText("D:\\old", "D:\\docs")), dialog.isOpenedOnCancel,
      context.count(MethodName.ChatFolderAttach)];
    await ConfirmDialogPart.answerAsync(true);
    await Wait.until(() => expect(context.count(MethodName.ChatFolderAttach)).toBe(2));

    expect([first, asked]).toEqual([new ChatFolderAttachParams("c1", "D:\\docs"), [Resources.replaceFolderTitle, true, true, 1]]);
  });

  it("attaches nothing when no folder is chosen, and detaches the chat's folder", async () => {
    await placement.attachFolder(SampleData.conversation);
    await placement.detachFolder(SampleData.conversation);

    expect([context.count(MethodName.ChatFolderAttach), ConversationIdParams.fromJson(context.parametersOf(MethodName.ChatFolderDetach)).conversationId])
      .toEqual([0, "c1"]);
  });

  it("adds a chosen folder beside the chat's folder, adds nothing when none is chosen, and removes one", async () => {
    await placement.addFolder(SampleData.conversation);
    context.chosenFolder = "D:/api";
    await placement.addFolder(SampleData.conversation);
    await placement.removeFolder(SampleData.conversation, "D:/api");

    expect([context.count(MethodName.ChatFolderAdd), ChatFolderAttachParams.fromJson(context.parametersOf(MethodName.ChatFolderAdd)),
      ChatFolderAttachParams.fromJson(context.parametersOf(MethodName.ChatFolderRemove))])
      .toEqual([1, new ChatFolderAttachParams("c1", "D:/api"), new ChatFolderAttachParams("c1", "D:/api")]);
  });
});
