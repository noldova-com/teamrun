/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { ChatFolderAttachParams, Chat, ChatIdParams, ChatMoveParams, MethodName, ProjectOpenParams } from "@noldova/teamrun.protocol";
import { DialogService } from "@noldova/ui.components.angular";

import { ChatPlacement } from "../../../src/app/services/chat-placement";
import { ChatStoreService } from "../../../src/app/services/chat-store.service";
import { Resources } from "../../../src/resources";
import { ConfirmDialogPart } from "../../fixtures/confirm-dialog-part.fixture";
import type { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { PartReads } from "../../fixtures/part-reads.fixture";
import { Required } from "../../fixtures/required.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { Wait } from "../../fixtures/wait.fixture";

describe("ChatPlacement", () => {
  const loose = new Chat("c1", null, "First", SampleData.timestamp, SampleData.timestamp);
  let context: FakeWindowPartContext;
  let store: ChatStoreService;
  let placement: ChatPlacement;
  let files: number | null;

  beforeEach(async () => {
    files = 0;
    context = SampleData.createContext()
      .answer(MethodName.ChatFolderCount, () => files)
      .answer(MethodName.ChatMove, t => SampleData.conversation.withProjectId(ChatMoveParams.fromJson(t).projectId, SampleData.timestamp).toJson())
      .answer(MethodName.ProjectOpen, () => SampleData.otherProject.toJson())
      .answer(MethodName.ChatFolderAttach, t => SampleData.conversation.withAttachedFolder(ChatFolderAttachParams.fromJson(t).folder, SampleData.timestamp).toJson())
      .answer(MethodName.ChatFolderDetach, () => SampleData.conversation.toJson())
      .answer(MethodName.ChatFolderAdd, t => SampleData.conversation.withExtraFolders([ChatFolderAttachParams.fromJson(t).folder], SampleData.timestamp).toJson())
      .answer(MethodName.ChatFolderRemove, () => SampleData.conversation.toJson());
    TestBed.configureTestingModule({});
    store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    placement = new ChatPlacement(context, store, TestBed.inject(DialogService));
  });

  afterEach(async () => {
    await ConfirmDialogPart.closedAsync();
    ChatStoreService.release(context);
  });

  const attachAsync = async (folder: string): Promise<Chat> => {
    await store.attachFolder("c1", folder);
    return Required.of(store.conversation("c1"));
  };
  const confirmButton = (): HTMLElement => PartReads.one(document, "nol-teamrun-confirm-dialog .nol-teamrun-confirm");

  it("moves a chat that has a project into another without counting or asking", async () => {
    await placement.moveToProject(SampleData.conversation, SampleData.otherProject);

    expect([context.count(MethodName.ChatFolderCount), ChatMoveParams.fromJson(context.parametersOf(MethodName.ChatMove)),
      ConfirmDialogPart.isOpen]).toEqual([0, new ChatMoveParams("c1", "p2"), false]);
  });

  it("asks before moving a loose chat with files, naming the count and project, and moves once confirmed", async () => {
    files = 3;
    const moving = placement.moveToProject(loose, SampleData.otherProject);
    const dialog = await ConfirmDialogPart.openedAsync();
    const asked = [dialog.title, dialog.text.includes(Resources.formatMoveText(3, "other")), dialog.confirmLabel, dialog.isOpenedOnCancel,
      context.count(MethodName.ChatMove)];

    await moving;
    await ConfirmDialogPart.answerAsync(true);
    await Wait.until(() => expect(context.count(MethodName.ChatMove)).toBe(1));

    expect(asked).toEqual([Resources.moveTitle, true, Resources.moveConfirmLabel, true, 0]);
  });

  it("leaves a loose chat where it is when the move is declined, or when its files can't be counted", async () => {
    files = 2;
    await placement.moveToProject(loose, SampleData.otherProject);
    await ConfirmDialogPart.openedAsync();
    await ConfirmDialogPart.answerAsync(false);
    context.fail(MethodName.ChatFolderCount, "Not readable");

    await placement.moveToProject(loose, SampleData.otherProject);

    expect([context.count(MethodName.ChatMove), ConfirmDialogPart.isOpen]).toEqual([0, false]);
  });

  it("opens a chosen folder as a project and moves the chat there, and does nothing when no folder is chosen", async () => {
    await placement.moveToFolder(SampleData.conversation);
    const unchosen = [context.count(MethodName.ProjectOpen), context.count(MethodName.ChatMove)];
    context.chosenFolder = "D:\\other";

    await placement.moveToFolder(SampleData.conversation);

    expect([unchosen, ProjectOpenParams.fromJson(context.parametersOf(MethodName.ProjectOpen)).rootPath,
      ChatMoveParams.fromJson(context.parametersOf(MethodName.ChatMove))]).toEqual([[0, 0], "D:\\other", new ChatMoveParams("c1", "p2")]);
  });

  it("leaves the chat where it is when the chosen folder can't be opened as a project", async () => {
    context.chosenFolder = "D:\\other";
    context.fail(MethodName.ProjectOpen, "Not a folder");

    await placement.moveToFolder(SampleData.conversation);

    expect([context.count(MethodName.ProjectOpen), context.count(MethodName.ChatMove)]).toEqual([1, 0]);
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

  it("attaches nothing when no folder is chosen", async () => {
    await placement.attachFolder(SampleData.conversation);

    expect(context.count(MethodName.ChatFolderAttach)).toBe(0);
  });

  it("asks before detaching the chat's folder, naming it, and detaches it only once confirmed", async () => {
    const attached = await attachAsync("D:\\docs");
    placement.detachFolder(attached);
    const dialog = await ConfirmDialogPart.openedAsync();
    const asked = [dialog.title, dialog.text.includes(Resources.formatDetachFolderText("D:\\docs")), dialog.confirmLabel, dialog.isOpenedOnCancel];
    await ConfirmDialogPart.answerAsync(false);
    const cancelled = context.count(MethodName.ChatFolderDetach);

    placement.detachFolder(attached);
    await ConfirmDialogPart.openedAsync();
    await ConfirmDialogPart.answerAsync(true);
    await Wait.until(() => expect(context.count(MethodName.ChatFolderDetach)).toBe(1));

    expect([asked, cancelled, ChatIdParams.fromJson(context.parametersOf(MethodName.ChatFolderDetach)).chatId])
      .toEqual([[Resources.detachFolderTitle, true, Resources.detachFolderConfirmLabel, true], 0, "c1"]);
  });

  it("asks again, naming the folder attached meanwhile, instead of detaching a folder its question didn't name", async () => {
    placement.detachFolder(await attachAsync("D:\\docs"));
    await ConfirmDialogPart.openedAsync();
    await attachAsync("D:\\other");
    confirmButton().click();
    await Wait.until(() => expect(PartReads.text(document, "nol-teamrun-confirm-dialog p")).toBe(Resources.formatDetachFolderText("D:\\other")));
    const unasked = context.count(MethodName.ChatFolderDetach);
    await ConfirmDialogPart.openedAsync();
    await ConfirmDialogPart.answerAsync(true);
    await Wait.until(() => expect(store.conversation("c1")?.attachedFolder).toBeNull());

    expect([unasked, context.count(MethodName.ChatFolderDetach)]).toEqual([0, 1]);
  });

  it("detaches nothing once confirmed when the folder was detached meanwhile, or the chat is gone", async () => {
    placement.detachFolder(await attachAsync("D:\\docs"));
    await ConfirmDialogPart.openedAsync();
    await store.detachFolder("c1");
    await ConfirmDialogPart.answerAsync(true);
    placement.detachFolder(new Chat("gone", null, "Gone", SampleData.timestamp, SampleData.timestamp).withAttachedFolder("D:\\docs", SampleData.timestamp));
    await ConfirmDialogPart.openedAsync();
    await ConfirmDialogPart.answerAsync(true);

    expect([ConfirmDialogPart.isOpen, context.count(MethodName.ChatFolderDetach)]).toEqual([false, 1]);
  });

  it("asks nothing and detaches nothing for a chat without an attached folder", () => {
    placement.detachFolder(SampleData.conversation);

    expect([ConfirmDialogPart.isOpen, context.count(MethodName.ChatFolderDetach)]).toEqual([false, 0]);
  });

  it("adds a chosen folder beside the chat's folder, adds nothing when none is chosen", async () => {
    await placement.addFolder(SampleData.conversation);
    context.chosenFolder = "D:/api";
    await placement.addFolder(SampleData.conversation);

    expect([context.count(MethodName.ChatFolderAdd), ChatFolderAttachParams.fromJson(context.parametersOf(MethodName.ChatFolderAdd))])
      .toEqual([1, new ChatFolderAttachParams("c1", "D:/api")]);
  });

  it("asks before removing an extra folder, naming it, and removes it only once confirmed", async () => {
    placement.removeFolder(SampleData.conversation, "D:/api");
    const dialog = await ConfirmDialogPart.openedAsync();
    const asked = [dialog.title, dialog.text.includes(Resources.formatRemoveFolderText("D:/api")), dialog.confirmLabel, dialog.isOpenedOnCancel];
    await ConfirmDialogPart.answerAsync(false);
    const cancelled = context.count(MethodName.ChatFolderRemove);

    placement.removeFolder(SampleData.conversation, "D:/api");
    await ConfirmDialogPart.openedAsync();
    await ConfirmDialogPart.answerAsync(true);
    await Wait.until(() => expect(context.count(MethodName.ChatFolderRemove)).toBe(1));

    expect([asked, cancelled, ChatFolderAttachParams.fromJson(context.parametersOf(MethodName.ChatFolderRemove))])
      .toEqual([[Resources.removeFolderTitle, true, Resources.removeFolderConfirmLabel, true], 0, new ChatFolderAttachParams("c1", "D:/api")]);
  });
});
