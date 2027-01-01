/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { windowPart } from "@noldova/browser.window";
import { FailureCode } from "@noldova/desktop.protocol";
import { type CommandContribution, LinkPlace, RuntimeRequestException } from "@noldova/desktop.window";
import {
  AuthStatus,
  Chat,
  ChatIdParams,
  ChatListParams,
  ChatResponder,
  ChatResponderParams,
  ChatMember,
  ChatMemberParams,
  DailyBackup,
  DataFolder,
  ErrorCode,
  EventName,
  Harness,
  KeptBackup,
  MessagePageParams,
  MessageStatus,
  MethodName,
  Project,
  Provider,
  ProviderEnabledParams,
  ProviderKindInstallation,
  ProviderKindInstallState,
  Teammate
} from "@noldova/teamrun.protocol";

import { ChatAction } from "../../src/app/enums/chat-action";
import { ChatFileActions } from "../../src/app/models/chat-file-actions";
import { BrowserAvailability } from "../../src/app/services/browser-availability";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { ConversationActions } from "../../src/app/services/conversation-actions";
import { CommandTargetsService } from "../../src/app/services/command-targets.service";
import { DailyBackupNote } from "../../src/app/services/daily-backup-note";
import { SelectedFiles } from "../../src/app/services/selected-files";
import { TeamRunCommands } from "../../src/app/teamrun-commands";
import { Resources } from "../../src/resources";
import { BrowserPartContext } from "../fixtures/browser-part-context.fixture";
import { DeferredResponse } from "../fixtures/deferred-response.fixture";
import { FakeWindowPartContext } from "../fixtures/fake-window-part-context.fixture";
import { Required } from "../fixtures/required.fixture";
import { SampleData } from "../fixtures/sample-data.fixture";
import { Wait } from "../fixtures/wait.fixture";

describe("TeamRun's commands", () => {
  const older = new Chat("c2", "p1", "Second", "2026-09-09T08:00:00.000Z", "2026-09-09T08:00:00.000Z", false, null, new ChatResponder("alice"));
  let context: FakeWindowPartContext;
  let store: ChatStoreService;

  const command = (name: string): CommandContribution => {
    const found = TeamRunCommands.of(context).find(t => t.name === name);
    if (Object.isUndefined(found))
      throw new Error(`TeamRun has no command ${name}.`);
    return found;
  };
  const load = async (configure: (context: FakeWindowPartContext) => void = () => undefined): Promise<void> => {
    context = SampleData.createContext();
    configure(context);
    store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    await Wait.until(() => expect(store.isBusy()).toBe(false));
  };
  const withConversations = (t: FakeWindowPartContext): void => {
    t.answer(MethodName.ChatList, u => ChatListParams.fromJson(u).projectId === "p1" ? [SampleData.conversation.toJson(), older.toJson()] : []);
  };

  afterEach(() => {
    ChatStoreService.release(context);
  });

  describe("quoting selected text", () => {
    const selection = { length: 4 };
    const pressed = { length: 4, text: "Ship", markdown: "**Ship**" };
    let place: HTMLElement;

    beforeEach(() => {
      place = document.body.appendChild(document.createElement("div"));
      place.innerHTML = '<div data-nol-teamrun-conversation="c2"><p id="in-chat">Ship it.</p></div><p id="elsewhere">Ship it.</p>';
    });

    afterEach(() => {
      document.getSelection()?.removeAllRanges();
      place.remove();
      vi.restoreAllMocks();
    });

    const filesOf = (id: string): unknown[] => {
      const asked: unknown[] = [];
      CommandTargetsService.of(context).provideFiles(id, new ChatFileActions(
        (path, messageId, sourceChatId) => asked.push(["open", path, messageId, sourceChatId]),
        (path, sourceChatId) => asked.push(["show", path, sourceChatId])));
      return asked;
    };
    const quotesOf = (id: string): string[] => {
      const quoted: string[] = [];
      CommandTargetsService.of(context).provideComposer(id, () => undefined, () => false, () => undefined, () => false, t => quoted.push(t));
      return quoted;
    };
    const select = (selector: string): void => {
      const chosen = place.querySelector(selector);
      if (!Object.isNull(chosen))
        document.getSelection()?.selectAllChildren(chosen);
    };

    it("quotes into the chat the text is selected in, and text from another panel into the chat shown", async () => {
      await load(withConversations);
      await store.conversationInView("c1");
      const [first, second] = [quotesOf("c1"), quotesOf("c2")];
      const quote = command(Resources.quoteCommand);

      select("#in-chat");
      await quote.runAsync(pressed);
      select("#elsewhere");
      await quote.runAsync({ ...pressed, markdown: "Else" });

      expect([first, second]).toEqual([["Else"], ["**Ship**"]]);
    });

    it("offers Quote only on a selection and with a message box to quote into, and a new chat on any selection", async () => {
      await load(withConversations);
      const [quote, fresh] = [command(Resources.quoteCommand), command(Resources.quoteInNewChatCommand)];
      const offers = (): boolean[] => [quote.isApplicable(selection), fresh.isApplicable(selection)];

      const without = offers();
      select("#in-chat");
      quotesOf("c2");

      expect([without, offers(), quote.isApplicable(null), fresh.isApplicable(null)]).toEqual([[false, true], [true, true], false, false]);
    });

    it("does nothing without the selected text, which comes with the press", async () => {
      await load(withConversations);
      select("#in-chat");
      const quoted = quotesOf("c2");

      await command(Resources.quoteCommand).runAsync(selection);

      expect(quoted).toEqual([]);
    });

    it("quotes into a new chat in the project of the chat the text is selected in", async () => {
      await load(withConversations);
      const started = vi.spyOn(ConversationActions, "start").mockResolvedValueOnce(SampleData.conversation).mockResolvedValueOnce(null);
      const quoted = quotesOf("c1");
      select("#in-chat");

      await command(Resources.quoteInNewChatCommand).runAsync(pressed);
      await command(Resources.quoteInNewChatCommand).runAsync(pressed);

      expect([started.mock.calls.map(t => t[2]), quoted]).toEqual([["p1", "p1"], ["**Ship**"]]);
    });

    it("opens and shows the file of a link in the selection, from the message it's in, and offers neither for a web address or without a chat's folder", async () => {
      await load(withConversations);
      const [open, show] = [command(Resources.openSelectedFileCommand), command(Resources.showSelectedFileCommand)];
      const on = (url: string): { length: number; url: string } => ({ length: 4, url });
      Required.of(place.querySelector("#in-chat")).setAttribute(Resources.messageIdAttribute, "m1");
      select("#in-chat");
      const offers = (url: string): boolean[] => [open, show].map(t => t.isApplicable(on(url)));

      const closed = offers("docs/guide.md");
      await open.runAsync(on("docs/guide.md"));
      const asked = filesOf("c2");
      const path = SelectedFiles.pathOf(context, store, "docs/guide.md");
      await open.runAsync(on("docs/guide.md"));
      await show.runAsync(on("docs/guide.md"));
      await show.runAsync(on("https://example.com/guide.md"));

      expect([closed, offers("docs/guide.md"), offers("https://example.com/guide.md"), open.isApplicable({ url: "docs/guide.md" })])
        .toEqual([[false, false], [true, true], [false, false], false]);
      expect(path).toMatch(/guide\.md$/);
      expect(asked).toEqual([["open", path, "m1", "c2"], ["show", path, "c2"]]);
    });

    it("finds the file of a link in a reply from another chat in that chat's folder, while Quote still goes to the chat it's read in", async () => {
      await load(withConversations);
      place.innerHTML = '<div data-nol-teamrun-conversation="c2"><div data-nol-teamrun-source-chat="c9"><p id="in-reply">Ship it.</p></div></div>';
      const folderOf = vi.spyOn(store, "folderOf").mockImplementation(t => t === "c9" ? "/other" : "/shown");
      const [asked, quoted] = [filesOf("c2"), quotesOf("c2")];
      select("#in-reply");

      await command(Resources.openSelectedFileCommand).runAsync({ length: 4, url: "guide.md" });
      await command(Resources.showSelectedFileCommand).runAsync({ length: 4, url: "guide.md" });
      await command(Resources.quoteCommand).runAsync(pressed);
      folderOf.mockReturnValue(null);

      expect([asked, quoted]).toEqual([[["open", "/other/guide.md", null, "c9"], ["show", "/other/guide.md", "c9"]], ["**Ship**"]]);
      expect(command(Resources.openSelectedFileCommand).isApplicable({ length: 4, url: "guide.md" })).toBe(false);
    });

    it("searches the web for the selected text in the Browser, says when that fails, and offers it only while the Browser is on and up to 500 characters", async () => {
      await load(withConversations);
      const search = command(Resources.searchSelectionCommand);
      const offers = (length: number): boolean => search.isApplicable({ length });
      const without = offers(4);
      BrowserAvailability.register(context);
      try {
        await search.runAsync(pressed);
        const off = [offers(4), context.ranCommands.length];
        context.changeDependency("browser", true);
        await search.runAsync(selection);
        await search.runAsync(pressed);

        expect([without, off, offers(500), offers(501), search.isApplicable({}), search.isApplicable({ length: null }), search.isApplicable(null)])
          .toEqual([false, [false, 0], true, false, false, false, false]);
        expect(context.ranCommands).toEqual([{ name: "browser.search", commandArguments: { text: "Ship" } }]);

        vi.spyOn(context, "runCommandAsync").mockRejectedValueOnce(new Error("The Browser stopped."));
        await search.runAsync(pressed);
        await Wait.until(() => expect(context.shownNotices(Resources.chatActionFailedNotice).map(t => [t.key, t.title, t.text]))
          .toEqual([[Resources.formatNoticeKey(ChatAction.OpenBrowser, "browser.search"), "Couldn't open the Browser", "The Browser stopped."]]));
      }
      finally {
        BrowserAvailability.release(context);
      }
    });

    it("turns every row on with a selection it can act on, and off without one", async () => {
      await load(withConversations);
      const rows = [Resources.quoteCommand, Resources.quoteInNewChatCommand, Resources.searchSelectionCommand, Resources.openSelectedFileCommand,
        Resources.showSelectedFileCommand].map(t => command(t));
      select("#in-chat");
      quotesOf("c2");
      filesOf("c2");
      BrowserAvailability.register(context);
      try {
        context.changeDependency("browser", true);

        expect(rows.map(t => [t.isEnabled({ ...pressed, url: "guide.md" }), t.isEnabled(null)])).toEqual(rows.map(() => [true, false]));
      }
      finally {
        BrowserAvailability.release(context);
      }
    });

    it("opens the file of a link selected outside any chat in the chat shown, and does nothing while none is shown", async () => {
      await load(withConversations);
      const [open, show, quote] = [command(Resources.openSelectedFileCommand), command(Resources.showSelectedFileCommand), command(Resources.quoteCommand)];
      const on = { ...pressed, url: "guide.md" };
      const [asked, quoted] = [filesOf("c1"), quotesOf("c1")];
      document.getSelection()?.removeAllRanges();
      const shown = vi.spyOn(store, "shownConversationId").mockReturnValue(null);

      const offered = [open.isApplicable(on), show.isApplicable(on), quote.isApplicable(on)];
      for (const row of [open, show, quote])
        await row.runAsync(on);
      const before = [...asked, ...quoted];
      shown.mockReturnValue("c1");
      await open.runAsync(on);

      expect([offered, before]).toEqual([[false, false, false], []]);
      expect(asked).toEqual([["open", SelectedFiles.pathOf(context, store, "guide.md"), null, "c1"]]);
    });

    it("quotes into a new chat of the selected project while no chat is shown", async () => {
      await load();
      const started = vi.spyOn(ConversationActions, "start").mockResolvedValue(null);
      document.getSelection()?.removeAllRanges();

      await command(Resources.quoteInNewChatCommand).runAsync(pressed);

      expect(started.mock.calls.map(t => t[2])).toEqual([store.selectedProjectId()]);
    });
  });

  describe("bringing forward an empty chat for a teammate it adds", () => {
    const pilot = new Teammate("pilot", "Pilot", null, "copilot-1", Harness.Provider, null, null, "t", "t");
    const providerOf = (id: string, kind: string, enabled: boolean): Provider =>
      new Provider(id, kind, "Work", `D:\\profiles\\${kind}`, AuthStatus.LoggedIn, null, null, null, null, SampleData.timestamp, enabled);
    const keptOf = async (responder: ChatResponder | null, providers: readonly Provider[]): Promise<ChatResponderParams[]> => {
      const empty = new Chat("c9", null, Resources.newConversationTitle, SampleData.timestamp, SampleData.timestamp).withResponder(responder);
      const members: ChatMember[] = [];
      await load(t => t.answer(MethodName.ChatList, u => Object.isNull(ChatListParams.fromJson(u).projectId) ? [empty.toJson()] : [])
        .answer(MethodName.ChatListEmpty, u => Object.isNull(ChatListParams.fromJson(u).projectId) ? [empty.toJson()] : [])
        .answer(MethodName.ChatTouch, () => SampleData.touched(empty).toJson())
        .answer(MethodName.ProviderList, () => providers.map(u => u.toJson()))
        .answer(MethodName.TeammateList, () => [pilot.toJson()])
        .answer(MethodName.ChatListMembers, () => members.map(u => u.toJson()))
        .answer(MethodName.ChatAddMember, () => {
          members.push(new ChatMember("c9", "pilot", "t", null, false));
          return null;
        }));

      expect((await ConversationActions.start(context, store, null, "pilot"))?.id).toBe("c9");
      expect(context.requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.ChatAddMember)).map(t => t.parameters))
        .toEqual([new ChatMemberParams("c9", "pilot").toJson()]);
      return context.requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.ChatResponderSet))
        .map(t => ChatResponderParams.fromJson(t.parameters));
    };

    it("chooses the teammate for the empty chat it brings forward, over the one that chat kept", async () => {
      const kept = await keptOf(new ChatResponder("gone"),
        [providerOf("claude-1", "claude", true), providerOf("copilot-1", "copilot", true)]);

      expect(kept).toEqual([new ChatResponderParams("c9", new ChatResponder("pilot"), true)]);
    });
  });

  it("starts a conversation in the selected project, opens it and keeps it open", async () => {
    const created = new Chat("c9", "p1", Resources.newConversationTitle, SampleData.timestamp, SampleData.timestamp, false, null, new ChatResponder("alice"));
    await load(t => t.answer(MethodName.ChatCreate, () => created.toJson()));
    const newConversation = command(Resources.newConversationCommand);
    expect(newConversation.isEnabled(null)).toBe(true);

    await expect(newConversation.runAsync(null)).resolves.toBeNull();

    expect(context.parametersOf(MethodName.ChatCreate)).toEqual({ projectId: "p1", title: null, teammateId: "alice" });
    expect(context.openedDocuments)
      .toEqual([{ name: "teamrun.conversation", instance: "c9", title: created.title, options: { preview: true, breadcrumb: ["repo"] } }]);
    expect(context.keptDocuments).toEqual([{ name: "teamrun.conversation", instance: "c9" }]);
  });

  it("brings the project's empty new chat to the front and focuses its composer instead of starting another, also when run again before the composer shows", async () => {
    const created = new Chat("c9", "p1", Resources.newConversationTitle, SampleData.timestamp, SampleData.timestamp);
    await load(t => SampleData.keepCreatedEmpty(t, () => created));
    const newConversation = command(Resources.newConversationCommand);
    let focused = 0;

    await newConversation.runAsync(null);
    await newConversation.runAsync(null);
    CommandTargetsService.of(context).provideComposer("c9", () => focused++, () => true);
    await Wait.until(() => expect(focused).toBe(1));
    await newConversation.runAsync(null);

    expect([context.count(MethodName.ChatCreate), focused]).toEqual([1, 2]);
    expect(context.openedDocuments.map(t => t.instance)).toEqual(["c9", "c9", "c9"]);
    expect(context.keptDocuments.map(t => t.instance)).toEqual(["c9", "c9", "c9"]);
  });

  it("starts another chat once the open one has something sent or in its composer, and when its members can't be read starts none and shows why", async () => {
    await load(t => SampleData.keepCreatedEmpty(t, () => new Chat(`c${8 + context.count(MethodName.ChatCreate)}`, "p1", Resources.newConversationTitle,
      SampleData.timestamp, SampleData.timestamp)));
    const newConversation = command(Resources.newConversationCommand);

    await newConversation.runAsync(null);
    CommandTargetsService.of(context).provideComposer("c9", () => undefined, () => false);
    await newConversation.runAsync(null);
    context.fail(MethodName.ChatListMembers, "Chat is gone");
    await newConversation.runAsync(null);

    expect(context.count(MethodName.ChatCreate)).toBe(2);
    expect(context.openedDocuments.map(t => t.instance)).toEqual(["c9", "c10"]);
    expect(context.noticeText()).toBe("Chat is gone");
  });

  it("starts one chat for New chat run twice without waiting, the second bringing forward the chat the first started", async () => {
    const created = new Chat("c9", "p1", Resources.newConversationTitle, SampleData.timestamp, SampleData.timestamp);
    await load(t => SampleData.keepCreatedEmpty(t, () => created));
    const newConversation = command(Resources.newConversationCommand);

    await Promise.all([newConversation.runAsync(null), newConversation.runAsync(null)]);

    expect(context.count(MethodName.ChatCreate)).toBe(1);
    expect(context.openedDocuments.map(t => t.instance)).toEqual(["c9", "c9"]);
  });

  it("waits for the chat settings writes still on their way before it looks for an empty chat, so a chat whose settings the person just chose starts another", async () => {
    const first = new Chat("c9", "p1", Resources.newConversationTitle, SampleData.timestamp, SampleData.timestamp);
    const held = new DeferredResponse();
    const chosen = new Set<string>();
    await load(t => SampleData.keepCreatedEmpty(t, () => context.count(MethodName.ChatCreate) === 1 ? first
      : new Chat("c10", "p1", Resources.newConversationTitle, SampleData.timestamp, SampleData.timestamp)));
    const newConversation = command(Resources.newConversationCommand);
    await newConversation.runAsync(null);
    context.answer(MethodName.ChatListEmpty, () => chosen.has(first.id) ? [] : [first.toJson()]);
    context.answer(MethodName.ChatResponderSet, async t => {
      const params = ChatResponderParams.fromJson(t);
      if (params.responder?.teammateId === "alice")
        await held.promise;
      else
        chosen.add(params.chatId);
      return first.withResponder(params.responder).toJson();
    });

    const kept = store.setResponder(first.id, new ChatResponder("alice"));
    const picked = store.setResponder(first.id, new ChatResponder("bob"));
    const started = newConversation.runAsync(null);
    await Wait.until(() => expect(context.count(MethodName.ChatResponderSet)).toBe(1));
    held.resolve(null);
    await Promise.all([kept, picked, started]);

    expect(context.count(MethodName.ChatCreate)).toBe(2);
    expect(context.openedDocuments.map(t => t.instance)).toEqual(["c9", "c10"]);
  });

  it("brings forward an empty chat the runtime lists although its tab hasn't shown a composer, preferring one whose composer shows, and starts one when it lists none", async () => {
    const created = new Chat("c9", "p1", Resources.newConversationTitle, SampleData.timestamp, SampleData.timestamp, false, null, new ChatResponder("alice"));
    let empty = [SampleData.conversation, older];
    await load(t => {
      withConversations(t);
      t.answer(MethodName.ChatListEmpty, () => empty.map(u => u.toJson())).answer(MethodName.ChatCreate, () => created.toJson())
        .answer(MethodName.ChatTouch, u => SampleData.touched([SampleData.conversation, older].find(v => v.id === ChatIdParams.fromJson(u).chatId)!).toJson());
    });
    const newConversation = command(Resources.newConversationCommand);
    let focused = 0;

    await newConversation.runAsync(null);
    CommandTargetsService.of(context).provideComposer("c1", () => focused++, () => true);
    await newConversation.runAsync(null);
    empty = [];
    await newConversation.runAsync(null);

    expect([context.count(MethodName.ChatCreate), focused]).toEqual([1, 1]);
    expect(context.openedDocuments.map(t => t.instance)).toEqual(["c2", "c1", "c9"]);
    expect(context.parametersOf(MethodName.ChatListEmpty)).toEqual({ projectId: "p1" });
  });

  it("moves the empty chat it brings forward to the top of the project's newest-first list, as a new chat shows, and opens none when that fails", async () => {
    await load(t => {
      withConversations(t);
      t.answer(MethodName.ChatListEmpty, () => [older.toJson()]).answer(MethodName.ChatTouch, () => SampleData.touched(older).toJson());
    });
    const newConversation = command(Resources.newConversationCommand);
    expect(store.newestConversationsOf("p1").map(t => t.id)).toEqual(["c1", "c2"]);

    await newConversation.runAsync(null);
    const moved = store.newestConversationsOf("p1").map(t => t.id);
    context.fail(MethodName.ChatTouch, "Chat is gone");
    await newConversation.runAsync(null);

    expect([moved, context.parametersOf(MethodName.ChatTouch), context.openedDocuments.map(t => t.instance), context.noticeText()])
      .toEqual([["c2", "c1"], { chatId: "c2" }, ["c2"], "Chat is gone"]);
  });

  it("starts no chat and shows why when the project's empty chats can't be read", async () => {
    await load(t => t.fail(MethodName.ChatListEmpty, "Chats can't be read"));

    await command(Resources.newConversationCommand).runAsync(null);

    expect([context.count(MethodName.ChatCreate), context.openedDocuments.length, context.noticeText()]).toEqual([0, 0, "Chats can't be read"]);
  });

  it("starts a chat without a project while there is no project, asking for no folder", async () => {
    const created = new Chat("c9", null, Resources.newConversationTitle, SampleData.timestamp, SampleData.timestamp, false, null, new ChatResponder("alice"), false,
      "/data/chats/c9");
    await load(t => t.answer(MethodName.ProjectList, () => []).answer(MethodName.ChatCreate, () => created.toJson()));
    const newConversation = command(Resources.newConversationCommand);
    expect(newConversation.isEnabled(null)).toBe(true);

    await newConversation.runAsync(null);

    expect(context.folderChoices).toBe(0);
    expect(context.parametersOf(MethodName.ChatCreate)).toEqual({ projectId: null, title: null, teammateId: "alice" });
    expect(context.openedDocuments).toEqual([{ name: "teamrun.conversation", instance: "c9", title: created.title,
      options: { preview: true, breadcrumb: [Resources.chatsTitle] } }]);
  });

  it("opens the folder the person chooses as a project, and nothing when they cancel", async () => {
    const opened = new Project("p3", "new", "D:\\new", SampleData.timestamp);
    await load(t => t.answer(MethodName.ProjectOpen, () => opened.toJson()));
    const openProject = command(Resources.openProjectCommand);
    expect(openProject.isEnabled(null)).toBe(true);

    await openProject.runAsync(null);
    expect(context.count(MethodName.ProjectOpen)).toBe(0);
    context.chosenFolder = "D:\\new";
    await openProject.runAsync(null);

    expect(context.folderChoices).toBe(2);
    expect(context.parametersOf(MethodName.ProjectOpen)).toEqual({ rootPath: "D:\\new" });
    expect(store.projects().map(t => t.id)).toContain("p3");
  });

  it("opens the window's one search under the Chats filter, with no key of its own", async () => {
    await load();
    const search = command(Resources.searchConversationsCommand);

    await expect(search.runAsync(null)).resolves.toBeNull();

    expect([search.isEnabled(null), search.defaultKey ?? null]).toEqual([true, null]);
    expect(context.ranCommands).toEqual([{ name: "desktop.search", commandArguments: { source: "teamrun.chats" } }]);
  });

  it("shows the selected conversation and focuses its composer, and is offered only while a conversation is selected", async () => {
    await load();
    const focus = command(Resources.focusComposerCommand);
    let focused = 0;
    CommandTargetsService.of(context).provideComposer("c1", () => focused++);
    expect(focus.isEnabled(null)).toBe(false);
    await focus.runAsync(null);
    expect(focused).toBe(0);

    await store.selectConversation("c1");
    expect(focus.isEnabled(null)).toBe(true);
    await focus.runAsync(null);

    expect(focused).toBe(1);
    expect(context.openedDocuments.map(t => [t.instance, t.options])).toEqual([["c1", { preview: true, breadcrumb: ["repo"] }]]);
  });

  it("opens the Browser page of the chat on screen, in its project's workspace, is offered only while a chat shows, and says so when it can't", async () => {
    await load(withConversations);
    const open = command(Resources.openChatPageCommand);
    expect([open.title, open.icon, open.defaultKey?.text]).toEqual(["Open the chat's Browser page", "language", undefined]);
    expect(open.isEnabled(null)).toBe(false);
    await open.runAsync(null);
    expect(context.ranCommands).toEqual([]);

    await store.conversationInView("c1");
    expect(open.isEnabled(null)).toBe(true);
    await open.runAsync(null);
    await Wait.until(() => expect(context.ranCommands).toEqual([{ name: "browser.openPage", commandArguments: { profileKey: "p1", instance: "c1" } }]));
    vi.spyOn(context, "runCommandAsync").mockRejectedValueOnce(new Error("The Browser isn't installed."));
    await open.runAsync(null);
    await Wait.until(() => expect(context.shownNotices(Resources.chatActionFailedNotice).map(t => [t.key, t.title, t.text]))
      .toEqual([[Resources.formatNoticeKey(ChatAction.OpenPage, "c1"), "Couldn't open the page", Resources.chatPageNotShown]]));

    store.conversationOutOfView("c1");
    expect(open.isEnabled(null)).toBe(false);
  });

  it("opens the Browser page of the chat selected last while its messages still load, not the page of the chat selected before it", async () => {
    await load(withConversations);
    const open = command(Resources.openChatPageCommand);
    await store.conversationInView("c1");
    const held = new DeferredResponse();
    context
      .answer(MethodName.MessagePage, t => MessagePageParams.fromJson(t).chatId === older.id ? held.promise : SampleData.page([], false, false).toJson());

    const selected = store.conversationInView(older.id);
    await open.runAsync(null);
    await Wait.until(() => expect(context.ranCommands).toEqual([{ name: "browser.openPage", commandArguments: { profileKey: "p1", instance: older.id } }]));
    const loaded = store.isHistoryLoaded(older.id);
    held.resolve(SampleData.page([], false, false).toJson());
    await selected;

    expect([loaded, store.isHistoryLoaded(older.id)]).toEqual([false, true]);
  });

  it("opens a new Browser tab on an empty page in the person's own browsing each time, with no key, is offered only while the Browser module is on, and says so when it can't", async () => {
    await load();
    const open = command(Resources.openBrowserCommand);
    const listening = context.dependencyListeners.size;
    expect([open.title, open.icon, open.defaultKey?.text, open.isEnabled(null)]).toEqual(["Open browser", "language", undefined, false]);

    context.activeDependencies.add("browser");
    BrowserAvailability.register(context);
    try {
      expect(open.isEnabled(null)).toBe(true);
      await open.runAsync(null);
      await open.runAsync(null);
      expect(context.ranCommands).toEqual([{ name: "browser.openPage", commandArguments: {} },
        { name: "browser.openPage", commandArguments: {} }]);
      vi.spyOn(context, "runCommandAsync").mockRejectedValueOnce(new Error("The Browser stopped."));
      await open.runAsync(null);
      await Wait.until(() => expect(context.shownNotices(Resources.chatActionFailedNotice).map(t => [t.key, t.title, t.text]))
        .toEqual([[Resources.formatNoticeKey(ChatAction.OpenBrowser, "browser.openPage"), "Couldn't open the Browser", "The Browser stopped."]]));

      context.changeDependency("browser", false);
      expect(open.isEnabled(null)).toBe(false);
      context.changeDependency("computer-use", true);
      expect(open.isEnabled(null)).toBe(false);
      context.changeDependency("browser", true);
      expect(open.isEnabled(null)).toBe(true);
    }
    finally {
      BrowserAvailability.release(context);
    }

    expect([open.isEnabled(null), context.dependencyListeners.size]).toEqual([false, listening]);
  });

  it("offers Open browser only once the Browser module comes on when it was off as the window part started", async () => {
    await load();
    const open = command(Resources.openBrowserCommand);
    BrowserAvailability.register(context);
    try {
      expect(open.isEnabled(null)).toBe(false);
      context.changeDependency("browser", true);
      expect(open.isEnabled(null)).toBe(true);
    }
    finally {
      BrowserAvailability.release(context);
    }
  });

  it("opens nothing and shows no notice when the command runs while the Browser module is off, as a part's runCommandAsync runs it without asking whether it is enabled", async () => {
    await load();
    const open = command(Resources.openBrowserCommand);
    context.activeDependencies.add("browser");
    BrowserAvailability.register(context);
    try {
      context.changeDependency("browser", false);
      expect(await open.runAsync(null)).toBeNull();
      expect([context.ranCommands, context.shownNotices(Resources.chatActionFailedNotice)]).toEqual([[], []]);

      context.changeDependency("browser", true);
      await open.runAsync(null);
      expect(context.ranCommands).toEqual([{ name: "browser.openPage", commandArguments: {} }]);
    }
    finally {
      BrowserAvailability.release(context);
    }
  });

  it("opens the Browser with arguments the Browser's own command takes", async () => {
    await load();
    const browser = new BrowserPartContext();
    await windowPart.activateAsync(browser);
    const openPage = browser.commands.find(t => t.name === "browser.openPage");
    context.activeDependencies.add("browser");
    BrowserAvailability.register(context);
    try {
      await command(Resources.openBrowserCommand).runAsync(null);
    }
    finally {
      BrowserAvailability.release(context);
      await windowPart.deactivateAsync();
    }

    expect(context.ranCommands.map(t => openPage?.isApplicable(t.commandArguments ?? null))).toEqual([true]);
  });

  it("opens the selected conversation when it shows no composer yet, and focuses its composer once it appears, as the earlier app did", async () => {
    await load();
    let focused = 0;
    await store.selectConversation("c1");

    await command(Resources.focusComposerCommand).runAsync(null);
    expect(context.openedDocuments.map(t => [t.instance, t.options])).toEqual([["c1", { preview: true, breadcrumb: ["repo"] }]]);
    CommandTargetsService.of(context).provideComposer("c1", () => focused++);

    await Wait.until(() => expect(focused).toBe(1));
  });

  it("stops the selected conversation's running reply, and is offered only while one runs", async () => {
    await load(t => t.answer(MethodName.MessageListOpen, () => [SampleData.reply.toJson()])
      .answer(MethodName.RunningRepliesStop, () => [SampleData.withStatus(SampleData.reply, MessageStatus.Cancelled).toJson()]));
    const stop = command(Resources.stopReplyCommand);
    expect([store.screenConversationId(), stop.isEnabled(null)]).toEqual([null, false]);
    await stop.runAsync(null);
    expect(context.count(MethodName.RunningRepliesStop)).toBe(0);

    await store.selectConversation("c1");
    expect(stop.isEnabled(null)).toBe(true);
    await stop.runAsync(null);

    expect(context.parametersOf(MethodName.RunningRepliesStop)).toEqual({ messageIds: ["m2"] });
    expect(stop.isEnabled(null)).toBe(false);
    await stop.runAsync(null);
    expect(context.count(MethodName.RunningRepliesStop)).toBe(1);
  });

  it("takes back the selected conversation's message while it waits for the disk", async () => {
    const saving = new DeferredResponse();
    await load(t => t.answer(MethodName.MessageListOpen, () => [])
      .answer(MethodName.MessagePage, () => SampleData.page([SampleData.userMessage], false, false).toJson())
      .answer(MethodName.MessageSend, () => saving.promise).answer(MethodName.ChatCancel, () => {
        saving.reject(new RuntimeRequestException(FailureCode.Internal, "The message was stopped before it was sent."));
        return [];
      }));
    const stop = command(Resources.stopReplyCommand);
    await store.selectConversation("c1");
    const sending = store.send("ship it");
    const early = stop.isEnabled(null);
    store.markSlowSend("c1");
    const offered = stop.isEnabled(null);

    await stop.runAsync(null);
    const isSent = await sending;
    store.clearSlowSend("c1");

    expect([early, offered, isSent, stop.isEnabled(null), context.count(MethodName.RunningRepliesStop)]).toEqual([false, true, false, false, 0]);
    expect(context.parametersOf(MethodName.ChatCancel)).toEqual({ chatId: "c1", unsentOnly: true, sendId: expect.any(String) });
    expect(context.shownNotices(Resources.messageNotSentNotice)).toEqual([]);
  });

  it.each([MessageStatus.Pending, MessageStatus.AwaitingApproval])("offers no Stop while the selected conversation's only open reply is %s", async status => {
    const open = SampleData.withStatus(SampleData.reply, status);
    await load(t => t.answer(MethodName.MessageListOpen, () => [open.toJson()])
      .answer(MethodName.MessagePage, () => SampleData.page([SampleData.userMessage, open], false, false).toJson()));
    const stop = command(Resources.stopReplyCommand);

    await store.selectConversation("c1");
    await stop.runAsync(null);

    expect([store.runningReply()?.id, stop.isEnabled(null), context.count(MethodName.RunningRepliesStop)]).toEqual(["m2", false, 0]);
  });

  describe("while an opened project sets aside the chat on screen", () => {
    const elsewhere = new Chat("c3", "p2", "Elsewhere", SampleData.timestamp, SampleData.timestamp);
    const opening = (chats: readonly Chat[]): ((t: FakeWindowPartContext) => void) => (t: FakeWindowPartContext): void => {
      t.answer(MethodName.ChatList, u => {
        const projectId = ChatListParams.fromJson(u).projectId;
        return projectId === "p1" ? [SampleData.conversation.toJson()] : projectId === "p2" ? chats.map(v => v.toJson()) : [];
      }).answer(MethodName.ProjectOpen, () => SampleData.otherProject.toJson());
    };
    const setAside = async (selected: string | null): Promise<void> => {
      await store.conversationInView("c1");
      await store.openProject(SampleData.otherProject.rootPath);
      await Wait.until(() => expect(store.selectedConversationId()).toBe(selected));
      expect([store.selectedProjectId(), store.shownConversationId(), store.markedConversationId()]).toEqual(["p2", "c1", null]);
    };

    it("stops the running reply of the chat on screen", async () => {
      await load(t => {
        opening([])(t);
        t.answer(MethodName.MessageListOpen, () => [SampleData.reply.toJson()])
          .answer(MethodName.RunningRepliesStop, () => [SampleData.withStatus(SampleData.reply, MessageStatus.Cancelled).toJson()]);
      });
      const stop = command(Resources.stopReplyCommand);
      await setAside(null);

      expect(stop.isEnabled(null)).toBe(true);
      await stop.runAsync(null);

      expect(context.parametersOf(MethodName.RunningRepliesStop)).toEqual({ messageIds: ["m2"] });
    });

    it("shows and focuses the composer of the chat on screen, not the opened project's first chat it selects", async () => {
      await load(opening([elsewhere]));
      const focus = command(Resources.focusComposerCommand);
      const focused: string[] = [];
      for (const id of ["c1", "c3"])
        CommandTargetsService.of(context).provideComposer(id, () => focused.push(id));
      await setAside("c3");

      expect(focus.isEnabled(null)).toBe(true);
      await focus.runAsync(null);

      expect([focused, context.openedDocuments.map(t => t.instance)]).toEqual([["c1"], ["c1"]]);
    });
  });

  it("steps to the next and previous recent conversation and opens each, staying at either end", async () => {
    await load(withConversations);
    const next = command(Resources.nextConversationCommand);
    const previous = command(Resources.previousConversationCommand);
    const opened = (): string[] => context.openedDocuments.map(t => t.instance);
    expect([next.isEnabled(null), previous.isEnabled(null)]).toEqual([true, true]);

    await next.runAsync(null);
    expect(store.selectedConversationId()).toBe("c1");
    await next.runAsync(null);
    expect(store.selectedConversationId()).toBe("c2");
    await next.runAsync(null);
    await previous.runAsync(null);

    expect(store.selectedConversationId()).toBe("c1");
    expect(opened()).toEqual(["c1", "c2", "c2", "c1"]);
    expect(context.openedDocuments[1]?.options).toEqual({ preview: true, breadcrumb: ["repo"] });
  });

  it("moves the focused row up or down through the row mover the Projects view provides, enabled only while it has a row to move", async () => {
    await load();
    const up = command(Resources.moveRowUpCommand);
    const down = command(Resources.moveRowDownCommand);
    const targets = CommandTargetsService.of(context);
    const steps: number[] = [];
    let hasRow = false;

    expect([up.title, up.icon, up.defaultKey?.text, down.title, down.icon, down.defaultKey?.text])
      .toEqual(["Move row up", "arrow_upward", "Mod+Shift+ArrowUp", "Move row down", "arrow_downward", "Mod+Shift+ArrowDown"]);
    expect([up.isEnabled(null), down.isEnabled(null)]).toEqual([false, false]);
    await down.runAsync(null);
    const earlier = targets.provideRowMover(() => true, t => steps.push(t * 10));
    const later = targets.provideRowMover(() => hasRow, t => steps.push(t));
    expect(up.isEnabled(null)).toBe(false);
    hasRow = true;
    expect([up.isEnabled(null), down.isEnabled(null)]).toEqual([true, true]);
    await up.runAsync(null);
    await down.runAsync(null);
    earlier();
    expect(up.isEnabled(null)).toBe(true);
    later();

    expect([steps, up.isEnabled(null)]).toEqual([[-1, 1], false]);
  });

  it("steps twice for two quick presses made before the first conversation loads, and opens only where the steps end", async () => {
    const first = new DeferredResponse();
    let pages = 0;
    await load(t => {
      withConversations(t);
      t.answer(MethodName.MessagePage, () => ++pages === 1 ? first.promise : SampleData.page([], false, false).toJson());
    });
    const next = command(Resources.nextConversationCommand);

    const pressed = next.runAsync(null);
    await next.runAsync(null);
    first.resolve(SampleData.page([], false, false).toJson());
    await pressed;

    expect(store.selectedConversationId()).toBe("c2");
    expect(context.openedDocuments.map(t => t.instance)).toEqual(["c2"]);
  });

  it("shows TeamRun's database file, selected, in the system's file manager, at the path TeamRun's runtime gives", async () => {
    const folder = new DataFolder("/data/modules/teamrun", "/data/modules/teamrun/teamrun.sqlite", "/home/ada");
    await load(t => t.answer(MethodName.DataFolderRead, () => folder.toJson()));
    const show = command(Resources.showDataFolderCommand);
    expect(show.isEnabled(null)).toBe(true);

    await expect(show.runAsync(null)).resolves.toBeNull();

    expect(context.count(MethodName.DataFolderRead)).toBe(1);
    expect(context.shownInFolder).toEqual(["/data/modules/teamrun/teamrun.sqlite"]);
  });

  it("shows the newest daily backup, selected, in the system's file manager, and the database's folder while there is none", async () => {
    const folder = new DataFolder("/data/modules/teamrun", "/data/modules/teamrun/teamrun.sqlite", "/home/ada");
    await load(t => t.answer(MethodName.DataFolderRead, () => folder.toJson())
      .answer(MethodName.DailyBackupRead, () => new DailyBackup("/data/backups/b.sqlite", "2026-12-22T17:20:00.000Z", 1, null).toJson()));
    const show = command(Resources.showBackupsFolderCommand);
    expect(show.isEnabled(null)).toBe(true);

    await expect(show.runAsync(null)).resolves.toBeNull();
    context.answer(MethodName.DailyBackupRead, () => new DailyBackup(null, null, null, null).toJson());
    await expect(show.runAsync(null)).resolves.toBeNull();

    expect(context.shownInFolder).toEqual(["/data/backups/b.sqlite", "/data/modules/teamrun/teamrun.sqlite"]);
  });

  it("lets the kept backups go and shows one in its folder, once the setting's line knows of them", async () => {
    const kept = [new KeptBackup("a", "2026-12-20T17:20:00.000Z", 1, "/data/backups/a.sqlite")];
    await load(t => t.answer(MethodName.DailyBackupRead, () => new DailyBackup(null, null, null, null, kept).toJson())
      .answer(MethodName.DailyBackupLetGo, () => true));
    const commands = [command(Resources.letBackupsGoCommand), command(Resources.showKeptBackupCommand)];
    const before = commands.map(t => t.isEnabled(null));
    DailyBackupNote.register(context);
    await Wait.until(() => expect(commands.map(t => t.isEnabled(null))).toEqual([true, true]));

    for (const each of commands)
      await expect(each.runAsync(null)).resolves.toBeNull();
    DailyBackupNote.release(context);

    expect([before, context.questions.length, context.count(MethodName.DailyBackupLetGo), context.shownInFolder])
      .toEqual([[false, false], 1, 1, ["/data/backups/a.sqlite"]]);
  });

  it("fails with the runtime's reason and shows nothing when the folder can't be read, and with the file manager's when it can't show the file", async () => {
    const folder = new DataFolder("/data/modules/teamrun", "/data/modules/teamrun/teamrun.sqlite", "/home/ada");
    await load(t => t.fail(MethodName.DataFolderRead, "The runtime is gone."));
    const show = command(Resources.showDataFolderCommand);

    await expect(show.runAsync(null)).rejects.toThrow("The runtime is gone.");
    expect(context.shownInFolder).toEqual([]);
    context.answer(MethodName.DataFolderRead, () => folder.toJson());
    context.showInFolderFailure = "The file is missing.";
    await expect(show.runAsync(null)).rejects.toThrow("The file is missing.");

    expect(context.shownInFolder).toEqual(["/data/modules/teamrun/teamrun.sqlite"]);
  });

  it("opens TeamRun's documentation in the system's browser", async () => {
    await load();
    const open = command(Resources.openDocumentationCommand);
    expect(open.isEnabled(null)).toBe(true);

    await expect(open.runAsync(null)).resolves.toBeNull();

    expect([context.links, context.linkPlaces]).toEqual([["https://teamrun.noldova.dev/"], [LinkPlace.System]]);
  });

  it("offers no stepping while there are no conversations, and opens nothing if run anyway", async () => {
    await load(t => t.answer(MethodName.ChatList, () => []));
    const next = command(Resources.nextConversationCommand);

    expect(next.isEnabled(null)).toBe(false);
    await next.runAsync(null);
    expect(context.openedDocuments).toEqual([]);
  });
  it("takes the chat back from the archive that its notice's Undo names, and offers nothing without one", async () => {
    await load(t => {
      withConversations(t);
      t.answer(MethodName.ChatUnarchive, () => older.toJson());
    });
    const undo = command(Resources.undoArchiveCommand);

    await undo.runAsync(null);
    const none = context.count(MethodName.ChatUnarchive);
    await undo.runAsync({ [Resources.chatIdArgument]: "c2" });

    expect([undo.isEnabled(null), undo.isEnabled({ [Resources.chatIdArgument]: "c2" })]).toEqual([false, true]);
    expect([none, context.parametersOf(MethodName.ChatUnarchive)]).toEqual([0, new ChatIdParams("c2").toJson()]);
  });

  it("opens the chat a notice names, under its project, or as Untitled when the window doesn't list it or it was deleted", async () => {
    await load(withConversations);
    const open = command(Resources.openChatCommand);

    await open.runAsync({ [Resources.chatIdArgument]: "c2" });
    await open.runAsync({ [Resources.chatIdArgument]: "c7" });
    context.emit(EventName.ChatDeleted, new ChatIdParams("c2").toJson());
    await open.runAsync({ [Resources.chatIdArgument]: "c2" });

    expect(context.openedDocuments).toEqual([{ name: "teamrun.conversation", instance: "c2", title: older.title, options: { breadcrumb: ["repo"] } },
      ...["c7", "c2"].map(t => ({ name: "teamrun.conversation", instance: t, title: Resources.untitledConversation, options: { breadcrumb: [] } }))]);
  });

  it("marks the chat a notice names as opening, so its page waits for the messages as for a chat opened from the list", async () => {
    const page = new DeferredResponse();
    await load(t => {
      withConversations(t);
      t.answer(MethodName.MessagePage, u => MessagePageParams.fromJson(u).chatId === "c2" ? page.promise : SampleData.page([], false, false).toJson());
    });
    context.hasDocuments.set(true);
    const steps: string[] = [];

    await command(Resources.openChatCommand).runAsync({ [Resources.chatIdArgument]: "c2" });
    const read = Promise.resolve(store.openingReadAsync("c2")).then(() => steps.push(`waited ${String(store.isHistoryLoaded("c2"))}`));
    await new Promise<number>(resolve => requestAnimationFrame(resolve));
    steps.push("read");
    page.resolve(SampleData.page([], false, false).toJson());
    await read;

    expect(steps).toEqual(["read", "waited true"]);
  });

  it("opens the chat a notice an earlier version posted names as conversationId, and the chatId over it", async () => {
    await load(withConversations);
    const open = command(Resources.openChatCommand);

    expect(open.isEnabled({ conversationId: "c2" })).toBe(true);
    await open.runAsync({ conversationId: "c2" });
    await open.runAsync({ chatId: "c7", conversationId: "c2" });

    expect(context.openedDocuments.map(t => t.instance)).toEqual(["c2", "c7"]);
  });

  it("offers Open chat and Enable provider only with their id as text, and does nothing when run without one", async () => {
    await load(withConversations);
    const open = command(Resources.openChatCommand);
    const enable = command(Resources.enableProviderCommand);
    const refused = [null, "c2", ["c2"], { [Resources.chatIdArgument]: 2 }, { [Resources.chatIdArgument]: " " }, { [Resources.legacyChatIdArgument]: " " }, {}];

    expect(refused.map(t => open.isEnabled(t))).toEqual(refused.map(() => false));
    expect([open.isEnabled({ [Resources.chatIdArgument]: "c2" }), enable.isEnabled({ [Resources.providerIdArgument]: "codex-work" }),
      enable.isEnabled({ [Resources.chatIdArgument]: "codex-work" })]).toEqual([true, true, false]);
    await open.runAsync(null);
    await enable.runAsync(null);

    expect([context.openedDocuments, context.count(MethodName.ProviderSetEnabled)]).toEqual([[], 0]);
  });

  it("enables the provider a notice names, and shows why when it can't", async () => {
    await load(t => t.answer(MethodName.ProviderSetEnabled, u => SampleData.provider.withEnabled(ProviderEnabledParams.fromJson(u).enabled).toJson()));
    const enable = command(Resources.enableProviderCommand);

    await enable.runAsync({ [Resources.providerIdArgument]: SampleData.provider.id });
    expect(context.parametersOf(MethodName.ProviderSetEnabled)).toEqual({ providerId: SampleData.provider.id, enabled: true });
    context.fail(MethodName.ProviderSetEnabled, "The provider is gone.");
    await enable.runAsync({ [Resources.providerIdArgument]: SampleData.provider.id });

    expect(context.shownNotices(Resources.chatActionFailedNotice).map(t => [t.key, t.title, t.text]))
      .toEqual([[Resources.formatNoticeKey(ChatAction.EnableProvider, SampleData.provider.id), "Couldn't enable Work", "The provider is gone."]]);
  });

  it("updates the provider a notice names to its version, and offers it only with both", async () => {
    await load(t => t.answer(MethodName.ProviderKindInstall, () => new ProviderKindInstallation("codex", ProviderKindInstallState.Installing, null, 0, 0, "0.178.0").toJson()));
    const update = command(Resources.updateProviderCommand);

    const named = { [Resources.providerKindArgument]: "codex", [Resources.providerVersionArgument]: "0.180.0" };

    expect([null, { [Resources.providerKindArgument]: "codex" }, named].map(t => update.isEnabled(t))).toEqual([false, false, true]);
    await update.runAsync(null);
    await update.runAsync({ [Resources.providerKindArgument]: "codex" });
    expect(context.count(MethodName.ProviderKindInstall)).toBe(0);
    await update.runAsync(named);

    expect(context.parametersOf(MethodName.ProviderKindInstall)).toEqual({ kind: "codex", version: "0.180.0" });
  });

  it("offers Try again only while a load has failed, and loads it again", async () => {
    await load(t => t.fail(MethodName.ProviderToolList, "offline"));
    const reload = command(Resources.reloadCommand);
    expect(reload.isEnabled(null)).toBe(false);

    await store.refreshTools();
    expect(reload.isEnabled(null)).toBe(true);
    context.answer(MethodName.ProviderToolList, () => []);
    await reload.runAsync(null);

    expect([reload.isEnabled(null), context.shownNotices(Resources.loadFailedNotice)]).toEqual([false, []]);
  });

  it("loads again from Try again of this window's notice, and passes Try again of another window's notice to that window", async () => {
    await load(t => t.fail(MethodName.ProviderToolList, "offline"));
    const reload = command(Resources.reloadCommand);
    await store.refreshTools();
    const [notice] = context.shownNotices(Resources.loadFailedNotice);
    const tryAgain = notice?.actions[0]?.command;
    context.answer(MethodName.ProviderToolList, () => []);
    context.answer(MethodName.WindowReload, () => null);

    expect([reload.isEnabled({ [Resources.windowIdArgument]: "w2" }), tryAgain?.commandArguments])
      .toEqual([true, { [Resources.windowIdArgument]: store.windowId, [Resources.noticeKeyArgument]: Resources.formatNoticeKey(store.windowId, Resources.toolsLoad) }]);
    await reload.runAsync({ [Resources.windowIdArgument]: "w2" });
    expect([context.parametersOf(MethodName.WindowReload), context.shownNotices(Resources.loadFailedNotice).length]).toEqual([{ windowId: "w2" }, 1]);
    await reload.runAsync(tryAgain?.commandArguments ?? null);

    expect([reload.isEnabled(null), context.shownNotices(Resources.loadFailedNotice)]).toEqual([false, []]);
  });

  it("passes the notice a Try again names, so one for a closed window says so in its place", async () => {
    await load(t => t.refuse(MethodName.WindowReload, ErrorCode.NotFound, "The window is closed.", "w2"));
    const reload = command(Resources.reloadCommand);

    await reload.runAsync({ [Resources.windowIdArgument]: "w2", [Resources.noticeKeyArgument]: "w2/tools" });

    expect(context.shownNotices(Resources.loadFailedNotice).map(t => [t.key, t.title])).toEqual([["w2/tools", Resources.windowClosedTitle]]);
  });
});
