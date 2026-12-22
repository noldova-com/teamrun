/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import {
  Chat,
  ChatCreateParams,
  ChatIdParams,
  ChatListParams,
  ChatMember,
  ChatMemberParams,
  ChatResponder,
  ChatResponderParams,
  ChatSearchHit,
  DefaultTeammate,
  Harness,
  MethodName,
  ProjectOpenParams,
  RequestedSettings,
  Teammate
} from "@noldova/teamrun.protocol";

import { ComposerSettings } from "../../../src/app/models/composer-settings";
import { MessageFocus } from "../../../src/app/models/message-focus";
import { ChatStoreService } from "../../../src/app/services/chat-store.service";
import { CommandTargetsService } from "../../../src/app/services/command-targets.service";
import { ComposerChoicesService } from "../../../src/app/services/composer-choices.service";
import { ComposerDefaultService } from "../../../src/app/services/composer-default.service";
import { ConversationActions } from "../../../src/app/services/conversation-actions";
import { Resources } from "../../../src/resources";
import { DocumentMark } from "../../fixtures/document-mark.fixture";
import { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { HeldAnswer } from "../../fixtures/held-answer.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { SampleFlags } from "../../fixtures/sample-flags.fixture";
import { Wait } from "../../fixtures/wait.fixture";

describe("ConversationActions", () => {
  const created = new Chat("c2", "p1", "New chat", SampleData.timestamp, SampleData.timestamp);
  const third = new Chat("c3", "p1", "Third", SampleData.timestamp, "2026-09-01T08:00:00.000Z");
  const alice = new Teammate("alice", "Alice", null, "a1", Harness.Provider, "gpt-5", "high", "t", "t", "fast");
  const bob = new Teammate("bob", "Bob", null, "gone", Harness.Provider, "gpt-5", "high", "t", "t");
  const kept = new ChatResponder(null, new RequestedSettings("codex", "gpt-5-mini", "medium"), "a1");
  let context: FakeWindowPartContext;
  let store: ChatStoreService;

  beforeEach(async () => {
    localStorage.removeItem(Resources.composerChoicesStorageKey);
    context = SampleData.createContext()
      .answer(MethodName.ChatCreate, () => created.toJson())
      .answer(MethodName.ProjectOpen, () => SampleData.otherProject.toJson())
      .answer(MethodName.TeammateList, () => [alice.toJson(), bob.toJson()])
      .answer(MethodName.ChatList, t => ChatListParams.fromJson(t).projectId === "p1"
        ? [SampleData.conversation.toJson(), third.toJson()] : [])
      .answer(MethodName.ChatTouch, t => SampleData.touched(ChatIdParams.fromJson(t).chatId === "c3" ? third : SampleData.conversation).toJson())
      .answer(MethodName.ChatAddMember, () => null);
    TestBed.configureTestingModule({});
    store = ChatStoreService.of(context);
    await Wait.until(() => expect([store.projects().length, store.conversationsOf("p1").length, store.teammates().length]).toEqual([1, 2, 2]));
  });

  afterEach(() => {
    ComposerDefaultService.release(context);
    ChatStoreService.release(context);
    localStorage.removeItem(Resources.composerChoicesStorageKey);
  });

  it("places a chat under its project, a loose chat under Chats and its folder's name, and an unknown project nowhere", () => {
    expect([ConversationActions.breadcrumbOf(store, "p1", null), ConversationActions.breadcrumbOf(store, null, null),
      ConversationActions.breadcrumbOf(store, null, "D:\\docs\\notes"), ConversationActions.breadcrumbOf(store, "missing", null)])
      .toEqual([["repo"], [Resources.chatsTitle], [Resources.chatsTitle, "notes"], []]);
    expect([ConversationActions.placeOf(store, SampleData.conversation), ConversationActions.placeOf(store, new Chat("c3", null, "Loose", SampleData.timestamp,
      SampleData.timestamp)), ConversationActions.placeOf(store, null)]).toEqual(["repo", null, null]);
  });

  it("names a folder by its last part on either separator, keeping a folder with none", () => {
    expect(["D:\\docs\\notes", "/home/ann/notes", "/home/ann/", "notes"].map(t => ConversationActions.folderNameOf(t)))
      .toEqual(["notes", "notes", "/home/ann/", "notes"]);
  });

  it("opens a chat as a preview document with its place, or kept when asked, marking it as the chat being opened", () => {
    ConversationActions.open(context, store, SampleData.conversation);
    ConversationActions.open(context, store, SampleData.conversation, false);

    expect(context.openedDocuments.map(t => [t.name, t.instance, t.title, t.options?.preview, t.options?.breadcrumb]))
      .toEqual([[Resources.conversationDocumentName, "c1", "First", true, ["repo"]], [Resources.conversationDocumentName, "c1", "First", false, ["repo"]]]);
    expect(store.markedConversationId()).toBe("c1");
  });

  it("opens a search hit's chat with its place and shows the hit's message in it", async () => {
    const showing = ConversationActions.show(context, store, new ChatSearchHit("c1", "p1", "First", "m1", "hello", SampleData.timestamp, 0), null);
    const marked = store.markedConversationId();
    await showing;

    expect([context.openedDocuments.map(t => [t.name, t.instance, t.title, t.options?.breadcrumb]), marked, store.selectedConversationId(), store.focus()])
      .toEqual([[[Resources.conversationDocumentName, "c1", "First", ["repo"]]], "c1", "c1", new MessageFocus("c1", "m1", 0)]);
  });

  it("opens a flag's chat with its place and shows the message it came with", async () => {
    await ConversationActions.showFlagAsync(context, store, SampleFlags.of("f1", "Which branch?"));

    expect([context.openedDocuments.map(t => [t.name, t.instance, t.title, t.options?.breadcrumb]), store.selectedConversationId(), store.focus()])
      .toEqual([[[Resources.conversationDocumentName, "c1", "First", ["repo"]]], "c1", new MessageFocus("c1", "m-f1", 2)]);
  });

  it("opens nothing for a flag whose chat is gone, and points at no message once another chat was opened meanwhile", async () => {
    await ConversationActions.showFlagAsync(context, store, SampleFlags.of("f1", "Which branch?", "alice", "gone"));
    const gone = context.openedDocuments.length;

    const showing = ConversationActions.showFlagAsync(context, store, SampleFlags.of("f2", "Which branch?"));
    await Promise.all([showing, store.selectConversation("c3")]);

    expect([gone, store.selectedConversationId(), store.focus()]).toEqual([0, "c3", null]);
  });

  it("opens the chat of the newest of several flags at its message, out of the organization in view, and nothing without a flag", async () => {
    store.showOrganization("o1", true);
    await ConversationActions.showNewestFlagAsync(context, store, []);
    const none = [context.openedDocuments.length, store.organizationInView()];

    await ConversationActions.showNewestFlagAsync(context, store, [SampleFlags.of("f1", "Which branch?"), SampleFlags.of("f2", "Which name?", "alice", "c3", 5)]);

    expect([none, store.organizationInView(), context.openedDocuments.map(t => t.instance), store.selectedConversationId(), store.focus()])
      .toEqual([[0, "o1"], null, ["c3"], "c3", new MessageFocus("c3", "m-f2", 5)]);
  });

  it("opens the chat a step away among the recent chats, and nothing when there are no chats", async () => {
    const bare = SampleData.createContext().answer(MethodName.ChatList, () => []);
    const bareStore = ChatStoreService.of(bare);
    await Wait.until(() => expect(bareStore.loaded()).toBe(true));

    await ConversationActions.step(context, store, 1);
    await ConversationActions.step(context, store, 1);
    await ConversationActions.step(bare, bareStore, 1);
    ChatStoreService.release(bare);

    expect([context.openedDocuments.map(t => t.instance), bare.openedDocuments]).toEqual([["c1", "c3"], []]);
  });

  it("opens a chosen folder as a project, and nothing when no folder is chosen", async () => {
    await ConversationActions.openProject(context, store);
    const unchosen = context.count(MethodName.ProjectOpen);
    context.chosenFolder = "D:\\other";

    await ConversationActions.openProject(context, store);

    expect([unchosen, ProjectOpenParams.fromJson(context.parametersOf(MethodName.ProjectOpen)).rootPath]).toEqual([0, "D:\\other"]);
  });

  it("starts a new chat when the project has no empty one, opening and keeping it, and starts none when the empty chats can't be listed", async () => {
    const focused: string[] = [];
    CommandTargetsService.of(context).provideComposer("c2", () => focused.push("c2"));
    const chat = await ConversationActions.start(context, store, "p1");
    const opened = [context.openedDocuments.map(t => t.instance), context.keptDocuments];
    context.fail(MethodName.ChatListEmpty, "Not listed");

    const failed = await ConversationActions.start(context, store, "p1", null, () => undefined);

    expect([chat?.id, opened, failed, context.count(MethodName.ChatCreate), focused])
      .toEqual(["c2", [["c2"], [new DocumentMark(Resources.conversationDocumentName, "c2")]], null, 1, []]);
  });

  it("reuses a fresh empty chat of the project, touching it, opening and keeping it and focusing its composer", async () => {
    const focused: string[] = [];
    CommandTargetsService.of(context).provideComposer("c1", () => focused.push("c1"), () => true);
    context.answer(MethodName.ChatListEmpty, () => [SampleData.conversation.toJson()]);

    const chat = await ConversationActions.start(context, store, "p1");

    expect([chat?.id, chat?.updatedAt, context.count(MethodName.ChatCreate), context.count(MethodName.ChatAddMember),
      context.openedDocuments.map(t => t.instance), context.keptDocuments, focused])
      .toEqual(["c1", SampleData.touchedAt, 0, 0, ["c1"], [new DocumentMark(Resources.conversationDocumentName, "c1")], ["c1"]]);
  });

  it("runs two starts one after the other, so the second reuses the chat the first made", async () => {
    SampleData.keepCreatedEmpty(context, () => created);

    const chats = await Promise.all([ConversationActions.start(context, store, "p1"), ConversationActions.start(context, store, "p1")]);

    expect([chats.map(t => t?.id), context.count(MethodName.ChatCreate), context.count(MethodName.ChatTouch)]).toEqual([["c2", "c2"], 1, 1]);
  });

  it("reuses an empty chat with a composer before one without", async () => {
    CommandTargetsService.of(context).provideComposer("c3", () => undefined, () => true);
    context.answer(MethodName.ChatListEmpty, () => [SampleData.conversation.toJson(), third.toJson()]);

    const chat = await ConversationActions.start(context, store, "p1");

    expect([chat?.id, ChatIdParams.fromJson(context.parametersOf(MethodName.ChatTouch)).chatId]).toEqual(["c3", "c3"]);
  });

  it("skips an empty chat whose composer holds a draft and one whose members differ, and starts a new chat", async () => {
    CommandTargetsService.of(context).provideComposer("c1", () => undefined, () => false);
    context.answer(MethodName.ChatListEmpty, () => [SampleData.conversation.toJson(), third.toJson()])
      .answer(MethodName.ChatListMembers, t => ChatIdParams.fromJson(t).chatId === "c3"
        ? [new ChatMember("c3", "bob", "t", null, false).toJson()] : []);

    const chat = await ConversationActions.start(context, store, "p1");

    expect([chat?.id, context.count(MethodName.ChatTouch), context.requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.ChatListMembers))
      .map(t => ChatIdParams.fromJson(t.parameters).chatId).filter(t => t !== "c2")]).toEqual(["c2", 0, ["c3"]]);
  });

  it("starts no chat when an empty chat's members can't be listed", async () => {
    context.answer(MethodName.ChatListEmpty, () => [SampleData.conversation.toJson()]).fail(MethodName.ChatListMembers, "Not listed");

    const chat = await ConversationActions.start(context, store, "p1", null, () => undefined);

    expect([chat, context.count(MethodName.ChatCreate), context.count(MethodName.ChatTouch), context.openedDocuments]).toEqual([null, 0, 0, []]);
  });

  it("starts a new chat when an empty chat's composer gets a draft while its members are listed", async () => {
    let isFresh = true;
    const members = new HeldAnswer();
    CommandTargetsService.of(context).provideComposer("c1", () => undefined, () => isFresh);
    context.answer(MethodName.ChatListEmpty, () => [SampleData.conversation.toJson()]).answer(MethodName.ChatListMembers, () => members.promise);

    const started = ConversationActions.start(context, store, "p1");
    await Wait.until(() => expect(context.count(MethodName.ChatListMembers)).toBeGreaterThan(0));
    isFresh = false;
    members.resolve([]);
    const chat = await started;

    expect([chat?.id, context.count(MethodName.ChatTouch)]).toEqual(["c2", 0]);
  });

  it("starts a chat only once the chat's responder writes have ended", async () => {
    const write = new HeldAnswer();
    const released: boolean[] = [];
    context.answer(MethodName.ChatResponderSet, () => write.promise).answer(MethodName.ChatListEmpty, () => {
      released.push(write.isReleased);
      return [];
    });

    const writing = store.setResponder("c1", kept);
    const started = ConversationActions.start(context, store, "p1");
    await Wait.until(() => expect(context.count(MethodName.ChatResponderSet)).toBe(1));
    const asked = context.count(MethodName.ChatListEmpty);
    write.resolve(SampleData.conversation.withResponder(kept).toJson());
    await Promise.all([writing, started]);

    expect([asked, released]).toEqual([0, [true]]);
  });

  it("adds the teammate to a reused chat and sets its responder, keeping the chat's own settings of the teammate's kind", async () => {
    let touches = 0;
    context.answer(MethodName.ChatListEmpty, () => [SampleData.conversation.toJson()])
      .answer(MethodName.ChatTouch, () => (++touches === 1 ? SampleData.conversation : SampleData.conversation.withResponder(kept)).toJson());

    const first = await ConversationActions.start(context, store, "p1", "alice");
    const second = await ConversationActions.start(context, store, "p1", "alice");
    const responders = context.requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.ChatResponderSet))
      .map(t => ChatResponderParams.fromJson(t.parameters).responder);
    const added = context.requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.ChatAddMember))
      .map(t => ChatMemberParams.fromJson(t.parameters)).map(t => [t.chatId, t.teammateId]);

    expect([first?.id, second?.id, added, responders.map(t => [t?.teammateId, t?.providerId, t?.requested?.kind, t?.requested?.model])])
      .toEqual(["c1", "c1", [["c1", "alice"], ["c1", "alice"]], [[null, "a1", "codex", null], [null, "a1", "codex", "gpt-5-mini"]]]);
  });

  it("adds no member to a reused chat the teammate is in already, nor to a new chat it starts with the teammate", async () => {
    context.answer(MethodName.ChatListEmpty, () => [SampleData.conversation.toJson()])
      .answer(MethodName.ChatListMembers, () => [new ChatMember("c1", "alice", "t", null, false).toJson()]);
    const reused = await ConversationActions.start(context, store, "p1", "alice");
    context.answer(MethodName.ChatListEmpty, () => []);

    const fresh = await ConversationActions.start(context, store, "p1", "alice");

    expect([reused?.id, fresh?.id, ChatCreateParams.fromJson(context.parametersOf(MethodName.ChatCreate)).teammateId,
      context.count(MethodName.ChatAddMember), context.count(MethodName.ChatResponderSet)]).toEqual(["c1", "c2", "alice", 0, 0]);
  });

  it("sets no responder on a reused chat when no provider can answer for the teammate", async () => {
    const bare = SampleData.createContext().answer(MethodName.ProviderList, () => []).answer(MethodName.ProviderKindList, () => [])
      .answer(MethodName.TeammateList, () => [alice.toJson()]).answer(MethodName.ChatListEmpty, () => [SampleData.conversation.toJson()])
      .answer(MethodName.ChatTouch, () => SampleData.conversation.toJson()).answer(MethodName.ChatAddMember, () => null);
    const bareStore = ChatStoreService.of(bare);
    await Wait.until(() => expect([bareStore.conversationsOf("p1").length, bareStore.teammates().length]).toEqual([1, 1]));

    const chat = await ConversationActions.start(bare, bareStore, "p1", "alice");
    ChatStoreService.release(bare);

    expect([chat?.id, bare.count(MethodName.ChatAddMember), bare.count(MethodName.ChatResponderSet)]).toEqual(["c1", 1, 0]);
  });

  it("starts no chat when the teammate can't be added to the reused chat", async () => {
    context.answer(MethodName.ChatListEmpty, () => [SampleData.conversation.toJson()]).fail(MethodName.ChatAddMember, "Not added");

    const chat = await ConversationActions.start(context, store, "p1", "alice", () => undefined);

    expect([chat, context.count(MethodName.ChatResponderSet), context.openedDocuments, context.keptDocuments]).toEqual([null, 0, [], []]);
  });

  it("starts no chat when a new chat can't be made or an empty one can't be touched", async () => {
    context.fail(MethodName.ChatCreate, "Not made");
    const made = await ConversationActions.start(context, store, "p1", null, () => undefined);
    context.answer(MethodName.ChatListEmpty, () => [SampleData.conversation.toJson()]).fail(MethodName.ChatTouch, "Not touched");

    const touched = await ConversationActions.start(context, store, "p1", null, () => undefined);

    expect([made, touched, context.openedDocuments, context.keptDocuments]).toEqual([null, null, [], []]);
  });

  it("remembers the teammate's provider settings for the chat it starts with the teammate", async () => {
    const choices = TestBed.inject(ComposerChoicesService);

    const chat = await ConversationActions.startWith(context, store, choices, "p1", alice);

    expect([chat?.id, choices.choiceOf("c2")?.toJson()]).toEqual(["c2", new ComposerSettings("codex", "gpt-5", "high", "a1", "alice", "fast").toJson()]);
  });

  it("remembers the last sent settings, else the first kind's, for a teammate whose provider is gone", async () => {
    const choices = TestBed.inject(ComposerChoicesService);
    await ConversationActions.startWith(context, store, choices, "p1", bob);
    const first = choices.choiceOf("c2")?.toJson();
    context.answer(MethodName.ComposerDefaultRead, () => new ComposerSettings("claude", "opus", null, null).toJson());
    ComposerDefaultService.release(context);
    await Wait.until(() => expect(ComposerDefaultService.of(context).defaultChoice()?.kind).toBe("claude"));

    await ConversationActions.startWith(context, store, choices, "p1", bob);

    expect([first, choices.choiceOf("c2")?.toJson()])
      .toEqual([new ComposerSettings("codex", null, null, null, "bob").toJson(), new ComposerSettings("claude", "opus", null, null, "bob").toJson()]);
  });

  it("remembers the default teammate's settings for a teammate whose provider is gone", async () => {
    const choices = TestBed.inject(ComposerChoicesService);
    const bare = SampleData.createContext().answer(MethodName.ChatCreate, () => created.toJson())
      .answer(MethodName.DefaultTeammateRead, () => new DefaultTeammate(new RequestedSettings("claude", "sonnet", "high"), "claude-1").toJson());
    const bareStore = ChatStoreService.of(bare);
    await Wait.until(() => expect(bareStore.defaultTeammate()?.providerId).toBe("claude-1"));

    await ConversationActions.startWith(bare, bareStore, choices, "p1", bob);
    ComposerDefaultService.release(bare);
    ChatStoreService.release(bare);

    expect(choices.choiceOf("c2")?.toJson()).toEqual(new ComposerSettings("claude", "sonnet", "high", "claude-1", "bob").toJson());
  });

  it("remembers nothing for a chat it couldn't start, nor with no settings to start from", async () => {
    const choices = TestBed.inject(ComposerChoicesService);
    const bare = SampleData.createContext().answer(MethodName.ChatCreate, () => created.toJson()).answer(MethodName.ProviderKindList, () => []);
    const bareStore = ChatStoreService.of(bare);
    await Wait.until(() => expect(bareStore.loaded()).toBe(true));
    context.fail(MethodName.ChatListEmpty, "Not listed");

    const failed = await ConversationActions.startWith(context, store, choices, "p1", alice, () => undefined);
    const started = await ConversationActions.startWith(bare, bareStore, choices, "p1", bob);
    ComposerDefaultService.release(bare);
    ChatStoreService.release(bare);

    expect([failed, started?.id, choices.choiceOf("c2")]).toEqual([null, "c2", null]);
  });
});
