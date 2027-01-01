/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { signal, type Signal, type WritableSignal } from "@angular/core";
import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { GitChanged, GitFolderParams, GitNames, GitRepositoryScan, GitStatus, ScanEnd } from "@noldova/git.protocol";
import { GitFolder } from "@noldova/git.window";
import { ChatFolderAttachParams, ChatWrittenFolders, ChatWrittenFoldersParams, Chat, ChatListParams, ChatRewoundPayload, DetailEventPayload, DetailKind, EventName,
  MessageDetail, MessagePageParams, MethodName, Organization, OrganizationChat } from "@noldova/teamrun.protocol";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ChatGitRoots } from "../../../src/app/services/chat-git-roots";
import { ChatStoreService } from "../../../src/app/services/chat-store.service";
import { Resources } from "../../../src/resources";
import { DeferredResponse } from "../../fixtures/deferred-response.fixture";
import type { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { Wait } from "../../fixtures/wait.fixture";

describe("ChatGitRoots", () => {
  const second: Chat = new Chat("c2", "p1", "Second", SampleData.timestamp, SampleData.timestamp);
  const loose: Chat = new Chat("c3", null, "Loose", SampleData.timestamp, SampleData.timestamp);
  const written: MessageDetail = new MessageDetail(0, DetailKind.Command, "Write",
    { tool: "Write", input: { file_path: "D:\\api\\index.ts", content: "x" } }, SampleData.timestamp);
  const said: MessageDetail = SampleData.detail(1, DetailKind.Text, "Done.");

  let context: FakeWindowPartContext;
  let store: ChatStoreService;
  let folders: Map<string, readonly string[]>;
  let replies: Map<string, readonly string[]>;
  let held: DeferredResponse | null;
  let release: (() => void) | null;
  let roots: Signal<readonly string[]>;
  let chosen: WritableSignal<string | null>;
  let released: number;

  const asked = (): readonly (string | null)[] => context.requests.filter(t => t.method === Resources.formatQualifiedName(MethodName.ChatWrittenFolders))
    .map(t => ChatWrittenFoldersParams.fromJson(t.parameters).messageId);
  const asks = (): number => asked().length;
  const askedChats = (): readonly string[] => context.requests.filter(t => t.method === Resources.formatQualifiedName(MethodName.ChatWrittenFolders))
    .map(t => ChatWrittenFoldersParams.fromJson(t.parameters).chatId);
  const organization = (id: string, folder: string): JsonValue =>
    new Organization(id, id, folder, 0, SampleData.timestamp, SampleData.timestamp, [SampleData.departmentType], [], []).toJson();
  const kept = (): string | null => localStorage.getItem(Resources.chatGitRepositoriesStorageKey);
  const create = async (shown: string | null = "c1"): Promise<void> => {
    context = SampleData.createContext()
      .answer(MethodName.ChatList, t => ChatListParams.fromJson(t).projectId === SampleData.project.id ? [SampleData.conversation.toJson(), second.toJson()]
        : [loose.toJson()])
      .answer(MethodName.ChatWrittenFolders, async t => {
        const answer: Promise<JsonValue> | undefined = held?.promise;
        if (!Object.isUndefined(answer))
          return answer;
        const params = ChatWrittenFoldersParams.fromJson(t);
        return new ChatWrittenFolders((Object.isNull(params.messageId) ? folders.get(params.chatId) : replies.get(params.messageId)) ?? []).toJson();
      });
    store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    if (!Object.isNull(shown))
      await store.conversationInView(shown);
  };
  const provide = (): void => {
    release = ChatGitRoots.provide(context, store);
  };
  const restart = (): void => {
    release?.();
    provide();
  };

  beforeEach(() => {
    localStorage.removeItem(Resources.chatGitRepositoriesStorageKey);
    folders = new Map([["c1", ["D:\\repo\\src", "D:\\repo", "D:\\elsewhere"]], ["c2", []], ["c3", ["D:\\api"]]]);
    replies = new Map([[SampleData.reply.id, ["D:\\api", "D:\\repo\\src"]]]);
    held = null;
    release = null;
    roots = signal([]);
    chosen = signal(null);
    released = 0;
    vi.spyOn(GitFolder, "provideRoots").mockImplementation((_, given, choice) => {
      roots = given;
      chosen = choice;
      return () => {
        released += 1;
      };
    });
  });

  afterEach(() => {
    release?.();
    vi.restoreAllMocks();
    ChatStoreService.release(context);
    localStorage.removeItem(Resources.chatGitRepositoriesStorageKey);
  });

  it("gives the Git view each folder the shown chat's replies changed a file in, the most recent first, then the chat's folder, each once", async () => {
    await create();
    provide();

    await Wait.until(() => expect(roots()).toEqual(["D:\\elsewhere", "D:\\repo\\src", "D:\\repo"]));
    expect(GitFolder.provideRoots).toHaveBeenCalledWith(context, roots, chosen);
  });

  it("asks a newly shown chat's written folders only once that chat's first page is read", async () => {
    await create();
    provide();
    await Wait.until(() => expect(asks()).toBe(1));
    const read = new DeferredResponse();
    context.answer(MethodName.MessagePage, () => read.promise);

    const shown = store.conversationInView("c2");
    await Wait.until(() => expect(context.requests.some(t => t.method === Resources.formatQualifiedName(MethodName.MessagePage)
      && MessagePageParams.fromJson(t.parameters).chatId === "c2")).toBe(true));
    expect(asks()).toBe(1);
    read.resolve(SampleData.page([], false, false).toJson());
    await shown;

    await Wait.until(() => expect(asks()).toBe(2));
  });

  it("gives the chat's extra folders after the written ones and its folder, each once, and follows a folder added to the chat", async () => {
    await create();
    context
      .answer(MethodName.ChatFolderAdd, () => SampleData.conversation.withExtraFolders(["D:\\docs", "D:\\repo", "D:\\elsewhere"], SampleData.timestamp).toJson());
    provide();
    await Wait.until(() => expect(roots()).toEqual(["D:\\elsewhere", "D:\\repo\\src", "D:\\repo"]));

    await store.addFolder("c1", "D:\\docs");

    await Wait.until(() => expect(roots()).toEqual(["D:\\elsewhere", "D:\\repo\\src", "D:\\repo", "D:\\docs"]));
    expect(asks()).toBe(1);
  });

  it("shows, through Git's own roots, the repository of an extra folder when the chat's folder holds none, whether the chat is shown with it or it is added while shown", async () => {
    vi.mocked(GitFolder.provideRoots).mockRestore();
    folders.set("c1", []);
    folders.set("c2", []);
    await create("c2");
    context.answerModule(GitNames.scanRepositoriesMethod, t => {
      const folder = GitFolderParams.fromJson(t).folder;
      return (folder === SampleData.project.rootPath ? new GitRepositoryScan(ScanEnd.Complete, []) : new GitRepositoryScan(ScanEnd.Repository, [folder]))
        .toJson();
    }).answer(MethodName.ChatFolderAdd, u => {
      const params = ChatFolderAttachParams.fromJson(u);
      return (params.chatId === "c1" ? SampleData.conversation : second).withExtraFolders([params.folder], SampleData.timestamp).toJson();
    });
    await store.addFolder("c1", "D:\\clone");
    provide();
    await Wait.until(() => expect(GitFolder.folder()).toBe("D:\\repo"));

    await store.addFolder("c2", "D:\\other");
    await Wait.until(() => expect(GitFolder.folder()).toBe("D:\\other"));
    await store.conversationInView("c1");

    await Wait.until(() => expect([store.shownConversationId(), GitFolder.folder()]).toEqual(["c1", "D:\\clone"]));
  });

  it.each([
    { name: "shows the repository the chat's replies changed most recently ahead of the clones in the chat's folder, even after a write at that folder's top",
      changed: ["D:\\work\\src", "D:\\context\\src", "D:\\repo"], repository: false, choice: null, shown: "D:\\context" },
    { name: "shows the chat's folder when it is a repository and the replies changed a file at its top last",
      changed: ["D:\\work\\src", "D:\\context\\src", "D:\\repo"], repository: true, choice: null, shown: "D:\\repo" },
    { name: "shows a kept choice over the repository the chat's replies changed", changed: ["D:\\context\\src"], repository: false, choice: "D:\\repo\\web", shown: "D:\\repo\\web" },
    { name: "shows the first clone in the chat's folder when its replies changed nothing", changed: [], repository: false, choice: null, shown: "D:\\repo\\api" }
  ])("$name, through Git's own roots, with the chat's extra folder a clone", async ({ changed, repository, choice, shown }) => {
    vi.mocked(GitFolder.provideRoots).mockRestore();
    folders.set("c1", changed);
    localStorage.setItem(Resources.chatGitRepositoriesStorageKey, JSON.stringify({ c1: choice }));
    await create();
    context.answerModule(GitNames.scanRepositoriesMethod, t => {
      const folder = GitFolderParams.fromJson(t).folder;
      if (folder === SampleData.project.rootPath)
        return (repository ? new GitRepositoryScan(ScanEnd.Repository, [folder]) : new GitRepositoryScan(ScanEnd.Complete, ["D:\\repo\\api", "D:\\repo\\web"]))
          .toJson();

      return new GitRepositoryScan(ScanEnd.Repository, [folder.split("\\").slice(0, 2).join("\\")]).toJson();
    }).answer(MethodName.ChatFolderAdd, () => SampleData.conversation.withExtraFolders(["D:\\context"], SampleData.timestamp).toJson());
    await store.addFolder("c1", "D:\\context");

    provide();

    await Wait.until(() => expect(GitFolder.folder()).toBe(shown));
  });

  it("drops an extra folder removed from the chat, and keeps a folder the chat's replies wrote inside it", async () => {
    folders.set("c1", ["D:\\docs\\api"]);
    await create();
    context.answer(MethodName.ChatFolderAdd, () => SampleData.conversation.withExtraFolders(["D:\\docs"], SampleData.timestamp).toJson())
      .answer(MethodName.ChatFolderRemove, () => SampleData.conversation.withExtraFolders([], SampleData.timestamp).toJson());
    provide();
    await store.addFolder("c1", "D:\\docs");
    await Wait.until(() => expect(roots()).toEqual(["D:\\docs\\api", "D:\\repo", "D:\\docs"]));

    await store.removeFolder("c1", "D:\\docs");

    await Wait.until(() => expect(roots()).toEqual(["D:\\docs\\api", "D:\\repo"]));
    expect(asks()).toBe(1);
  });

  it("gives a chat its organization's default folder, and asks again whether that is a repository when it changes, not when another organization does", async () => {
    folders.set("c3", ["D:\\api", "D:\\new"]);
    await create("c1");
    const owned = new Chat("c3", null, "Owned", SampleData.timestamp, SampleData.timestamp, false, null, null, false, "D:\\chats\\c3", false, [], false, false,
      null, new OrganizationChat("o1", "alice"));
    context.answer(MethodName.OrganizationList, () => [organization("o1", "D:\\site"), organization("o2", "D:\\other")])
      .answerModule(GitNames.scanRepositoriesMethod, t => new GitRepositoryScan(ScanEnd.Repository, [GitFolderParams.fromJson(t).folder]).toJson());
    context.answer(MethodName.ChatList, t => [(Object.isNull(ChatListParams.fromJson(t).projectId) ? owned : SampleData.conversation).toJson()]);
    context.emit(EventName.StateInvalidated, null);
    await Wait.until(() => expect(store.conversation("c3")?.organizationChat).not.toBeNull());
    await store.conversationInView("c3");
    provide();
    await Wait.until(() => expect(roots()).toEqual(["D:\\new", "D:\\api", "D:\\site"]));

    context.emit(EventName.OrganizationChanged, organization("o2", "D:\\else"));
    context.emit(EventName.OrganizationChanged, organization("o1", "D:\\new"));

    await Wait.until(() => expect(roots()).toEqual(["D:\\new", "D:\\api"]));
    expect(asks()).toBe(2);
    await store.conversationInView("c1");
    await Wait.until(() => expect(asks()).toBe(3));
    context.emit(EventName.OrganizationChanged, organization("o1", "D:\\site"));
    await store.conversationInView("c2");
    await Wait.until(() => expect(askedChats().at(-1)).toBe("c2"));
    expect(askedChats()).toEqual(["c3", "c3", "c1", "c2"]);
  });

  it("asks for only the running reply's folders when it changes a file, puts them ahead of the chat's, and asks nothing for a detail that changes none or another reply's", async () => {
    await create();
    provide();
    await Wait.until(() => expect(asks()).toBe(1));
    await Wait.until(() => expect(store.runningReplyOf("c1")?.id).toBe(SampleData.reply.id));

    context.emit(EventName.DetailAppended, new DetailEventPayload(SampleData.reply.id, said).toJson());
    context.emit(EventName.DetailAppended, new DetailEventPayload("r8", written).toJson());
    const quiet = asks();
    context.emit(EventName.DetailUpdated, new DetailEventPayload(SampleData.reply.id, written).toJson());

    await Wait.until(() => expect(roots()).toEqual(["D:\\repo\\src", "D:\\api", "D:\\elsewhere", "D:\\repo"]));
    expect([quiet, asked()]).toEqual([1, [null, SampleData.reply.id]]);
  });

  it("asks Git once whether the chat's folder is a repository when the running reply changes a file at its top, and puts that folder first when it is", async () => {
    folders.set("c1", ["D:\\elsewhere"]);
    replies.set(SampleData.reply.id, ["D:\\repo"]);
    await create();
    context.answerModule(GitNames.scanRepositoriesMethod, t => new GitRepositoryScan(ScanEnd.Repository, [GitFolderParams.fromJson(t).folder]).toJson());
    provide();
    await Wait.until(() => expect(store.runningReplyOf("c1")?.id).toBe(SampleData.reply.id));
    context.emit(EventName.DetailAppended, new DetailEventPayload(SampleData.reply.id, written).toJson());
    await Wait.until(() => expect(roots()).toEqual(["D:\\repo", "D:\\elsewhere"]));
    replies.set(SampleData.reply.id, ["D:\\docs", "D:\\repo"]);

    context.emit(EventName.DetailUpdated, new DetailEventPayload(SampleData.reply.id, written).toJson());

    await Wait.until(() => expect(roots()).toEqual(["D:\\repo", "D:\\docs", "D:\\elsewhere"]));
    expect(context.requests.filter(t => t.method === GitNames.scanRepositoriesMethod).length).toBe(1);
  });

  it("asks once, for the running reply alone, for its changes made while it was asking, and gives that reply's folders when the chat's answer failed", async () => {
    await create();
    held = new DeferredResponse();
    provide();
    await Wait.until(() => expect(store.runningReplyOf("c1")?.id).toBe(SampleData.reply.id));
    await Wait.until(() => expect(asks()).toBe(1));
    context.emit(EventName.DetailAppended, new DetailEventPayload(SampleData.reply.id, written).toJson());
    context.emit(EventName.DetailUpdated, new DetailEventPayload(SampleData.reply.id, written).toJson());
    const waiting = asks();
    const failed = held;
    held = null;

    failed.reject(new Error("The runtime stopped."));

    await Wait.until(() => expect(roots()).toEqual(["D:\\repo\\src", "D:\\api", "D:\\repo"]));
    expect([waiting, asked()]).toEqual([1, [null, SampleData.reply.id]]);
  });

  it("asks for the whole chat once more when a resync comes after a running reply's change while it was asking", async () => {
    await create();
    held = new DeferredResponse();
    provide();
    await Wait.until(() => expect(store.runningReplyOf("c1")?.id).toBe(SampleData.reply.id));
    await Wait.until(() => expect(asks()).toBe(1));
    context.emit(EventName.DetailAppended, new DetailEventPayload(SampleData.reply.id, written).toJson());
    context.emit(EventName.StateResyncRequested, null);
    const first = held;
    held = null;

    first.resolve(new ChatWrittenFolders([]).toJson());

    await Wait.until(() => expect(roots()).toEqual(["D:\\elsewhere", "D:\\repo\\src", "D:\\repo"]));
    expect(asked()).toEqual([null, null]);
  });

  it("asks again after a resync and after the shown chat is rewound, not after another chat is", async () => {
    await create();
    provide();
    await Wait.until(() => expect(asks()).toBe(1));

    context.emit(EventName.ChatRewound, new ChatRewoundPayload("c2", 0).toJson());
    const other = asks();
    context.emit(EventName.ChatRewound, new ChatRewoundPayload("c1", 0).toJson());
    await Wait.until(() => expect(asks()).toBe(2));
    context.emit(EventName.StateResyncRequested, null);

    await Wait.until(() => expect(asks()).toBe(3));
    expect(other).toBe(1);
  });

  it("keeps each chat's chosen repository when another chat is shown, and gives it again after a restart", async () => {
    await create();
    provide();
    chosen.set("D:\\elsewhere");

    await store.conversationInView("c2");
    const other = chosen();
    const switched = kept();
    await store.conversationInView("c1");
    const back = chosen();
    restart();

    expect([other, switched, back, chosen(), released]).toEqual([null, JSON.stringify({ c1: "D:\\elsewhere" }), "D:\\elsewhere", "D:\\elsewhere", 1]);
  });

  it("gives a kept choice, keeps the shown chat's choice when the window hides, and drops a kept entry it can't read", async () => {
    localStorage.setItem(Resources.chatGitRepositoriesStorageKey, JSON.stringify({ c1: "D:\\gone", c4: 5 }));
    await create();
    provide();
    const given = chosen();
    chosen.set("D:\\repo\\src");

    globalThis.dispatchEvent(new Event(Resources.pageHideEvent));

    expect([given, kept()]).toEqual(["D:\\gone", JSON.stringify({ c1: "D:\\repo\\src" })]);
  });

  it("goes on giving the choice when the window's storage refuses it", async () => {
    await create();
    provide();
    chosen.set("D:\\elsewhere");
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("The quota is full.", "QuotaExceededError");
    });

    globalThis.dispatchEvent(new Event(Resources.pageHideEvent));

    expect([kept(), chosen()]).toEqual([null, "D:\\elsewhere"]);
  });

  it("reads a kept choice it can't parse as none", async () => {
    localStorage.setItem(Resources.chatGitRepositoriesStorageKey, "{");
    await create();
    provide();

    expect(chosen()).toBeNull();
  });

  it("reads kept choices that aren't an object of chats as none", async () => {
    localStorage.setItem(Resources.chatGitRepositoriesStorageKey, JSON.stringify(["D:\\repo"]));
    await create();
    provide();

    expect(chosen()).toBeNull();
  });

  it("gives only the written folders for a shown chat it has no record of", async () => {
    folders.set("c9", ["D:\\far"]);
    await create(null);
    provide();

    await store.conversationInView("c9");

    await Wait.until(() => expect(roots()).toEqual(["D:\\far"]));
    expect(context.requests.filter(t => t.method === Resources.formatQualifiedName(MethodName.ChatWrittenFolders))
      .every(t => ChatWrittenFoldersParams.fromJson(t.parameters).isShown)).toBe(true);
    expect(store.conversation("c9")).toBeNull();
  });

  describe("in a chat without a folder", () => {
    const own = "D:\\chats\\c3";
    const kept = Chat.fromJson({ ...loose.toJson(), folder: own, ownFolder: own });
    let heads: Map<string, string | null>;

    const foldersOf = (method: string): readonly string[] => context.requests.filter(t => t.method === method).map(t => GitFolderParams.fromJson(t.parameters).folder);
    const startAsync = async (folders: readonly string[]): Promise<void> => {
      await create(null);
      context.answer(MethodName.ChatList, t => Object.isNull(ChatListParams.fromJson(t).projectId) ? [kept.toJson()] : [SampleData.conversation.toJson()])
        .answer(MethodName.ChatWrittenFolders, () => new ChatWrittenFolders(folders).toJson())
        .answerModule(GitNames.watchMethod, () => null)
        .answerModule(GitNames.unwatchMethod, () => null)
        .answerModule(GitNames.statusMethod, t => {
          const head = heads.get(GitFolderParams.fromJson(t).folder);
          if (Object.isUndefined(head))
            throw new Error("Not a repository.");
          return new GitStatus("main", head, null, [], false, "f", null, null).toJson();
        });
      context.emit(EventName.StateInvalidated, null);
      await Wait.until(() => expect(store.conversation("c3")?.ownFolder).toBe(own));
      provide();
      await store.conversationInView("c3");
    };

    beforeEach(() => {
      heads = new Map([[own, null]]);
    });

    it("gives its own folder, and those written inside it, only from that repository's first commit on", async () => {
      await startAsync([`${own}\\src`, "D:\\api", own]);
      await Wait.until(() => expect(foldersOf(GitNames.statusMethod)).toEqual([own, `${own}\\src`]));
      expect(roots()).toEqual(["D:\\api"]);

      context.emitModule(GitNames.changedEvent, new GitChanged("D:\\api").toJson());
      context.emitModule(GitNames.changedEvent, new GitChanged(own).toJson());
      await Wait.until(() => expect(foldersOf(GitNames.statusMethod)).toEqual([own, `${own}\\src`, own]));
      expect(roots()).toEqual(["D:\\api"]);

      heads.set(own, "a".repeat(40));
      context.emitModule(GitNames.changedEvent, new GitChanged(own).toJson());
      await Wait.until(() => expect(roots()).toEqual([own, "D:\\api", `${own}\\src`]));
      context.emitModule(GitNames.changedEvent, new GitChanged(own).toJson());
      expect(foldersOf(GitNames.statusMethod).length).toBe(4);
    });

    it("gives a clone inside its own folder while that folder has no commit, and reads a folder without one again only after a resync that lists a new one", async () => {
      heads.set(`${own}\\clone`, "b".repeat(40));
      await startAsync([`${own}\\notes`, `${own}\\clone`]);

      await Wait.until(() => expect(roots()).toEqual([`${own}\\clone`]));
      context.emit(EventName.StateResyncRequested, null);
      await Wait.until(() => expect(asks()).toBe(2));
      await store.conversationInView("c1");
      await Wait.until(() => expect(foldersOf(GitNames.unwatchMethod)).toEqual([own]));

      expect(foldersOf(GitNames.statusMethod)).toEqual([own, `${own}\\notes`, `${own}\\clone`]);
      expect(foldersOf(GitNames.watchMethod)).toEqual([own]);
    });

    it("gives nothing and says why in the log when Git can't follow that folder and its written folders can't be read", async () => {
      heads.clear();
      await create(null);
      await startAsync([]);
      await Wait.until(() => expect(asks()).toBe(1));
      release?.();
      context.fail(MethodName.ChatWrittenFolders, "Busy.").answerModule(GitNames.watchMethod, () => {
        throw new Error("No watcher.");
      });

      provide();

      await Wait.until(() => expect(context.lines).toContain(Resources.formatChatFolderUnwatched(own, "Error: No watcher.")));
      await Wait.until(() => expect(foldersOf(GitNames.statusMethod)).toEqual([own, own]));
      expect(roots()).toEqual([]);
    });
  });

  it("gives no root while no chat is shown, only the written folders for a chat with no folder, and stops following once released", async () => {
    await create(null);
    provide();
    context.emit(EventName.OrganizationChanged, organization("o1", "D:\\site"));
    const none = [roots(), chosen()];
    const unasked = asks();
    await store.conversationInView("c3");
    await Wait.until(() => expect(roots()).toEqual(["D:\\api"]));
    release?.();
    release = null;

    context.emit(EventName.StateResyncRequested, null);
    globalThis.dispatchEvent(new Event(Resources.pageHideEvent));

    expect([none, unasked, asks(), released, kept()]).toEqual([[[], null], 0, 1, 1, JSON.stringify({})]);
  });
});
