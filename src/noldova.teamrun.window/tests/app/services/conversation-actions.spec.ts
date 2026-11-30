/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { Conversation, MethodName, ProjectOpenParams } from "@noldova/teamrun.protocol";

import { ChatStoreService } from "../../../src/app/services/chat-store.service";
import { ConversationActions } from "../../../src/app/services/conversation-actions";
import { Resources } from "../../../src/resources";
import { DocumentMark } from "../../fixtures/document-mark.fixture";
import type { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { Wait } from "../../fixtures/wait.fixture";

describe("ConversationActions", () => {
  const created = new Conversation("c2", "p1", "New chat", SampleData.timestamp, SampleData.timestamp);
  let context: FakeWindowPartContext;
  let store: ChatStoreService;

  beforeEach(async () => {
    context = SampleData.createContext()
      .answer(MethodName.ConversationCreate, () => created.toJson())
      .answer(MethodName.ProjectOpen, () => SampleData.otherProject.toJson());
    TestBed.configureTestingModule({});
    store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.projects().length).toBe(1));
  });

  afterEach(() => ChatStoreService.release(context));

  it("places a chat under its project, a loose chat under Chats and its folder's name, and an unknown project nowhere", () => {
    expect([ConversationActions.breadcrumbOf(store, "p1", null), ConversationActions.breadcrumbOf(store, null, null),
      ConversationActions.breadcrumbOf(store, null, "D:\\docs\\notes"), ConversationActions.breadcrumbOf(store, "missing", null)])
      .toEqual([["repo"], [Resources.chatsTitle], [Resources.chatsTitle, "notes"], []]);
    expect([ConversationActions.placeOf(store, SampleData.conversation), ConversationActions.placeOf(store, new Conversation("c3", null, "Loose", SampleData.timestamp,
      SampleData.timestamp)), ConversationActions.placeOf(store, null)]).toEqual(["repo", null, null]);
  });

  it("names a folder by its last part on either separator, keeping a folder with none", () => {
    expect(["D:\\docs\\notes", "/home/ann/notes", "/home/ann/", "notes"].map(t => ConversationActions.folderNameOf(t))).toEqual(["notes", "notes", "/home/ann/", "notes"]);
  });

  it("opens a chat as a preview document with its place, or kept when asked", () => {
    ConversationActions.open(context, store, SampleData.conversation);
    ConversationActions.open(context, store, SampleData.conversation, false);

    expect(context.openedDocuments.map(t => [t.name, t.instance, t.title, t.options?.preview, t.options?.breadcrumb]))
      .toEqual([[Resources.conversationDocumentName, "c1", "First", true, ["repo"]], [Resources.conversationDocumentName, "c1", "First", false, ["repo"]]]);
  });

  it("opens a chosen folder as a project, and nothing when no folder is chosen", async () => {
    await ConversationActions.openProject(context, store);
    const unchosen = context.count(MethodName.ProjectOpen);
    context.chosenFolder = "D:\\other";

    await ConversationActions.openProject(context, store);

    expect([unchosen, ProjectOpenParams.fromJson(context.parametersOf(MethodName.ProjectOpen)).rootPath]).toEqual([0, "D:\\other"]);
  });

  it("starts a new chat when the project has no empty one, opening and keeping it, and starts none when the empty chats can't be listed", async () => {
    const chat = await ConversationActions.start(context, store, "p1");
    const opened = [context.openedDocuments.map(t => t.instance), context.keptDocuments];
    context.fail(MethodName.ConversationListEmpty, "Not listed");

    const failed = await ConversationActions.start(context, store, "p1", null, () => undefined);

    expect([chat?.id, opened, failed, context.count(MethodName.ConversationCreate)])
      .toEqual(["c2", [["c2"], [new DocumentMark(Resources.conversationDocumentName, "c2")]], null, 1]);
  });
});
