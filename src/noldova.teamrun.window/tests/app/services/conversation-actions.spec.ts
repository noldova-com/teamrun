/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { FailureCode } from "@noldova/desktop.protocol";
import { RuntimeRequestException } from "@noldova/desktop.window";
import {
  Chat,
  ChatCreateParams,
  ChatIdParams,
  ChatInheritance,
  ChatListParams,
  ChatMember,
  ChatMemberParams,
  ChatResponder,
  ChatResponderParams,
  ChatRewoundPayload,
  ChatSearchHit,
  EventName,
  Harness,
  Message,
  MessageAuthor,
  MessageIdParams,
  MessageStatus,
  MethodName,
  PersonFlag,
  PersonFlagList,
  ProjectOpenParams,
  ReplySummary,
  RequestedSettings,
  Teammate,
  UsedTeammatesPayload
} from "@noldova/teamrun.protocol";

import { MessageFocus } from "../../../src/app/models/message-focus";
import { ChatStoreService } from "../../../src/app/services/chat-store.service";
import { CommandTargetsService } from "../../../src/app/services/command-targets.service";
import { ConversationActions } from "../../../src/app/services/conversation-actions";
import { PersonFlagStoreService } from "../../../src/app/services/person-flag-store.service";
import { Resources } from "../../../src/resources";
import { DeferredResponse } from "../../fixtures/deferred-response.fixture";
import { DocumentMark } from "../../fixtures/document-mark.fixture";
import { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { HeldAnswer } from "../../fixtures/held-answer.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { SampleFlags } from "../../fixtures/sample-flags.fixture";
import { Wait } from "../../fixtures/wait.fixture";

describe("ConversationActions", () => {
  const created = new Chat("c2", "p1", "New chat", SampleData.timestamp, SampleData.timestamp).withResponder(new ChatResponder("alice"));
  const third = new Chat("c3", "p1", "Third", SampleData.timestamp, "2026-09-01T08:00:00.000Z");
  const alice = new Teammate("alice", "Alice", null, "a1", Harness.Provider, "gpt-5", "high", "t", "t", "fast");
  const bob = new Teammate("bob", "Bob", null, "gone", Harness.Provider, "gpt-5", "high", "t", "t");
  const unanswered = SampleData.conversation.withResponder(null);
  let context: FakeWindowPartContext;
  let store: ChatStoreService;

  beforeEach(async () => {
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
    ChatStoreService.release(context);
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
    const flag = SampleFlags.of("f1", "Which branch?");
    SampleFlags.findIn(context, flag);

    await ConversationActions.showFlagAsync(context, store, flag);

    expect([context.openedDocuments.map(t => [t.name, t.instance, t.title, t.options?.breadcrumb]), store.selectedConversationId(), store.focus()])
      .toEqual([[[Resources.conversationDocumentName, "c1", "First", ["repo"]]], "c1", new MessageFocus("c1", "m-f1", 2)]);
  });

  it("opens nothing for a flag whose chat is gone, and points at no message once another chat was opened meanwhile", async () => {
    await ConversationActions.showFlagAsync(context, store, SampleFlags.of("f1", "Which branch?", "alice", "gone"));
    const gone = context.openedDocuments.length;

    const flag = SampleFlags.of("f2", "Which branch?");
    SampleFlags.findIn(context, flag);
    const showing = ConversationActions.showFlagAsync(context, store, flag);
    await Promise.all([showing, store.selectConversation("c3")]);

    expect([gone, store.selectedConversationId(), store.focus()]).toEqual([0, "c3", null]);
  });

  it.each([["before", 0], ["after", 1]] as const)(
    "shows no other message for a flag that is still listed after a rewind took its message, with another at its number %s the click", async (_, clickedAfter) => {
      const flag = new PersonFlag("f1", "c1", "alice", SampleData.userMessage.id, SampleData.userMessage.sequence, "Which branch?", SampleData.timestamp);
      SampleFlags.listIn(context, flag);
      SampleFlags.findIn(context);
      const flags = PersonFlagStoreService.of(context);
      onTestFinished(() => PersonFlagStoreService.release(context));
      await Wait.until(() => expect(flags.ofChat("c1")).toEqual([flag]));
      await store.selectConversation("c1");
      const reading = new DeferredResponse();
      context.answer(MethodName.PersonFlagList, () => reading.promise);
      const other = new Message("other", "c1", flag.messageSequence, MessageAuthor.User, null, MessageStatus.Completed, [], null, SampleData.timestamp, null,
        SampleData.timestamp);

      context.emit(EventName.ChatRewound, new ChatRewoundPayload("c1", flag.messageSequence).toJson());
      const steps = [(): Promise<void> => ConversationActions.showNewestFlagAsync(context, store, flags.ofChat("c1")),
        async (): Promise<void> => context.emit(EventName.MessageCreated, other.toJson())];
      for (const step of clickedAfter === 1 ? steps : steps.toReversed())
        await step();

      expect([flags.ofChat("c1"), store.history()?.find("other")?.sequence, store.focus()]).toEqual([[flag], flag.messageSequence, null]);
      expect(context.shownNotices(Resources.chatActionFailedNotice).map(t => t.text)).toEqual([Resources.foundMessageGone]);
      reading.resolve(new PersonFlagList([]).toJson());
    });

  it("opens the chat of the newest of several flags at its message, out of the organization in view, and nothing without a flag", async () => {
    store.showOrganization("o1", true);
    await ConversationActions.showNewestFlagAsync(context, store, []);
    const none = [context.openedDocuments.length, store.organizationInView()];

    const flags = [SampleFlags.of("f1", "Which branch?"), SampleFlags.of("f2", "Which name?", "alice", "c3", 5)];
    SampleFlags.findIn(context, ...flags);

    await ConversationActions.showNewestFlagAsync(context, store, flags);

    expect([none, store.organizationInView(), context.openedDocuments.map(t => t.instance), store.selectedConversationId(), store.focus()])
      .toEqual([[0, "o1"], null, ["c3"], "c3", new MessageFocus("c3", "m-f2", 5)]);
  });

  it("names and opens nothing for a chat that is gone", async () => {
    await ConversationActions.showReplyAsync(context, store, "gone", "m1");

    expect([ConversationActions.titleOf(context, store, "gone"), ConversationActions.tooltipOf(context, store, "gone"), context.openedDocuments])
      .toEqual([String.empty, null, []]);
  });

  it.each<[string, () => JsonValue, MessageFocus | null]>([
    ["gone", (): JsonValue => null, null],
    ["not read", (): JsonValue => {
      throw new RuntimeRequestException(FailureCode.Internal, "Not read");
    }, null],
    ["ended", (): JsonValue => ReplySummary.fromMessage(SampleData.reply).toJson(), new MessageFocus("c1", "r9", SampleData.reply.sequence)]
  ])("opens the chat of a reply that is %s, at its place when it has one", async (_, summary, focus) => {
    context.answer(MethodName.MessageSummary, summary);
    await ConversationActions.showReplyAsync(context, store, "c1", "r9");

    expect([context.openedDocuments.map(t => t.instance), store.selectedConversationId(), store.focus()]).toEqual([["c1"], "c1", focus]);
  });

  it("points at no ended reply once another chat was opened meanwhile", async () => {
    context.answer(MethodName.MessageSummary, () => ReplySummary.fromMessage(SampleData.reply).toJson());
    const showing = ConversationActions.showReplyAsync(context, store, "c1", "r9");
    await Promise.all([showing, store.selectConversation("c3")]);

    expect([store.selectedConversationId(), store.focus()]).toEqual(["c3", null]);
  });

  it.each([true, false])("stays at the message opened last in the same chat, when the first one's place is read before it: %s", async isReadFirst => {
    const reading = new DeferredResponse();
    const flag = SampleFlags.of("f1", "Which branch?");
    context.answer(MethodName.MessageSummary, t => MessageIdParams.fromJson(t).messageId === "r9" ? reading.promise
      : ReplySummary.fromMessage(SampleFlags.messageOf(flag)).toJson());
    const answer = (): void => reading.resolve(ReplySummary.fromMessage(SampleData.reply).toJson());
    const showing = ConversationActions.showReplyAsync(context, store, "c1", "r9");
    if (isReadFirst) {
      answer();
      await showing;
      expect(store.focus()?.messageId).toBe("r9");
    }
    await ConversationActions.showFlagAsync(context, store, flag);
    answer();
    await showing;

    expect(store.focus()?.messageId).toBe("m-f1");
  });

  it.each<[string, () => void | Promise<void>]>([
    ["opened another", () => store.selectConversation("c3")],
    ["closed its tab", () => store.conversationClosed("c1")],
    ["left every chat", () => store.deselectConversation()]
  ])("points at no reply whose place is read once the person has %s and come back", async (_, leaveAsync) => {
    const reading = new DeferredResponse();
    context.answer(MethodName.MessageSummary, () => reading.promise);
    const showing = ConversationActions.showReplyAsync(context, store, "c1", "r9");
    await Wait.until(() => expect(store.selectedConversationId()).toBe("c1"));
    await leaveAsync();
    await store.selectConversation("c1");
    reading.resolve(ReplySummary.fromMessage(SampleData.reply).toJson());
    await showing;

    expect([store.selectedConversationId(), store.focus()]).toEqual(["c1", null]);
  });

  it("still points at a reply whose place is read once another chat's tab is closed", async () => {
    const reading = new DeferredResponse();
    context.answer(MethodName.MessageSummary, () => reading.promise);
    const showing = ConversationActions.showReplyAsync(context, store, "c1", "r9");
    store.conversationClosed("c3");
    reading.resolve(ReplySummary.fromMessage(SampleData.reply).toJson());
    await showing;

    expect([store.selectedConversationId(), store.focus()?.messageId]).toEqual(["c1", "r9"]);
  });

  it("keeps the tab of a chat opened with a double-click", async () => {
    ConversationActions.showReplyClicked(context, store, "c1", null);
    document.body.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 2 }));

    await Wait.until(() => expect(context.openedDocuments.map(t => [t.instance, t.options?.preview])).toEqual([["c1", true], ["c1", false]]));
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

    const writing = store.setResponder("c1", new ChatResponder("bob"));
    const started = ConversationActions.start(context, store, "p1");
    await Wait.until(() => expect(context.count(MethodName.ChatResponderSet)).toBe(1));
    const asked = context.count(MethodName.ChatListEmpty);
    write.resolve(SampleData.conversation.withResponder(new ChatResponder("bob")).toJson());
    await Promise.all([writing, started]);

    expect([asked, released]).toEqual([0, [true]]);
  });

  it("adds the teammate to a reused chat without one, and has it answer there", async () => {
    context.answer(MethodName.ChatListEmpty, () => [unanswered.toJson()]).answer(MethodName.ChatListMembers, () => []).answer(MethodName.ChatTouch, () => unanswered.toJson());

    const chat = await ConversationActions.start(context, store, "p1", "bob");

    expect([chat?.id, context.allParametersOf(MethodName.ChatAddMember), context.allParametersOf(MethodName.ChatResponderSet)])
      .toEqual(["c1", [new ChatMemberParams("c1", "bob").toJson()], [new ChatResponderParams("c1", new ChatResponder("bob"), true).toJson()]]);
  });

  it("starts a chat with the teammate used last when none is named, and with none while the person has no teammate", async () => {
    const chosenBy = async (own: FakeWindowPartContext, teammates: readonly Teammate[], used: readonly string[]): Promise<string | null> => {
      own.answer(MethodName.TeammateList, () => teammates.map(t => t.toJson())).answer(MethodName.UsedTeammateList, () => new UsedTeammatesPayload(used).toJson())
        .answer(MethodName.ChatCreate, t => created.withResponder(Object.isNull(ChatCreateParams.fromJson(t).teammateId) ? null : new ChatResponder("bob")).toJson());
      const ownStore = ChatStoreService.of(own);
      await Wait.until(() => expect(ownStore.loaded()).toBe(true));

      await ConversationActions.start(own, ownStore, "p1");
      ChatStoreService.release(own);

      expect(own.count(MethodName.ChatResponderSet)).toBe(0);
      return ChatCreateParams.fromJson(own.parametersOf(MethodName.ChatCreate)).teammateId;
    };

    expect([await chosenBy(SampleData.createContext(), [alice, bob], ["gone", "bob", "alice"]), await chosenBy(SampleData.createContext(), [], [])]).toEqual(["bob", null]);
  });

  it("leaves an empty chat from before teammates answered alone, and starts a new one", async () => {
    const old = new Chat("c4", "p1", "Old", SampleData.timestamp, SampleData.timestamp, false, null, null, false, null, false, [], false, false, null, null, null, [], [], [], null,
      null, [], new ChatInheritance(new RequestedSettings("codex", null, null), "a1"));
    context.answer(MethodName.ChatList, t => ChatListParams.fromJson(t).projectId === "p1" ? [old.toJson()] : []).answer(MethodName.ChatListEmpty, () => [old.toJson()]);
    context.emit(EventName.StateInvalidated, null);
    await Wait.until(() => expect(store.conversationsOf("p1").map(t => t.id)).toContain("c4"));

    const chat = await ConversationActions.start(context, store, "p1");

    expect([chat?.id, context.count(MethodName.ChatTouch)]).toEqual(["c2", 0]);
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

  it("starts no chat when the teammate can't be added to the reused chat", async () => {
    context.answer(MethodName.ChatListEmpty, () => [unanswered.toJson()]).answer(MethodName.ChatListMembers, () => []).answer(MethodName.ChatTouch, () => unanswered.toJson())
      .fail(MethodName.ChatAddMember, "Not added");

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
});
