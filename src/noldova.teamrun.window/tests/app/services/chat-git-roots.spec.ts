/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { GitFolderParams, GitNames, GitRepositoryScan, ScanEnd } from "@noldova/git.protocol";
import { GitFolder } from "@noldova/git.window";
import { ChatIdParams, ChatWrittenFolders, Conversation, ConversationListParams, ConversationRewoundPayload, DetailEventPayload, DetailKind, EventName, Message,
  MessageAuthor, MessageDetail, MessageStatus, MethodName } from "@noldova/teamrun.protocol";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ChatGitRoots } from "../../../src/app/services/chat-git-roots";
import { ChatStoreService } from "../../../src/app/services/chat-store.service";
import { Resources } from "../../../src/resources";
import { DeferredResponse } from "../../fixtures/deferred-response.fixture";
import type { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { Wait } from "../../fixtures/wait.fixture";

describe("ChatGitRoots", () => {
  const second: Conversation = new Conversation("c2", "p1", "Second", SampleData.timestamp, SampleData.timestamp);
  const loose: Conversation = new Conversation("c3", null, "Loose", SampleData.timestamp, SampleData.timestamp);
  const running: Message = new Message("r9", "c1", 9, MessageAuthor.Provider, null, MessageStatus.Running, [], SampleData.provenance, SampleData.timestamp,
    SampleData.timestamp, null, []);
  const written: MessageDetail = new MessageDetail(0, DetailKind.Command, "Write",
    { tool: "Write", input: { file_path: "D:\\api\\index.ts", content: "x" } }, SampleData.timestamp);
  const said: MessageDetail = SampleData.detail(1, DetailKind.Text, "Done.");

  let context: FakeWindowPartContext;
  let store: ChatStoreService;
  let folders: Map<string, readonly string[]>;
  let held: DeferredResponse | null;
  let release: (() => void) | null;

  const asks = (): number => context.requests.filter(t => t.method === Resources.formatQualifiedName(MethodName.ChatWrittenFolders)).length;
  const scanned = (): string[] => context.requests.filter(t => t.method === GitNames.scanRepositoriesMethod).map(t => GitFolderParams.fromJson(t.parameters).folder);
  const kept = (): string | null => localStorage.getItem(Resources.chatGitRepositoriesStorageKey);
  const create = async (shown: string | null = "c1"): Promise<void> => {
    context = SampleData.createContext()
      .answer(MethodName.ConversationList, t => ConversationListParams.fromJson(t).projectId === SampleData.project.id ? [SampleData.conversation.toJson(), second.toJson()]
        : [loose.toJson()])
      .answer(MethodName.ChatWrittenFolders, async t => {
        const answer: Promise<JsonValue> | undefined = held?.promise;
        if (!Object.isUndefined(answer))
          return answer;
        return new ChatWrittenFolders(folders.get(ChatIdParams.fromJson(t).chatId) ?? []).toJson();
      })
      .answerModule(GitNames.scanRepositoriesMethod, t => new GitRepositoryScan(ScanEnd.Repository, [GitFolderParams.fromJson(t).folder]).toJson());
    store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    if (!Object.isNull(shown))
      await store.conversationInView(shown);
  };
  const provide = (): void => {
    release = ChatGitRoots.provide(context, store);
  };

  beforeEach(() => {
    localStorage.removeItem(Resources.chatGitRepositoriesStorageKey);
    folders = new Map([["c1", ["D:\\repo\\src", "D:\\repo", "D:\\elsewhere"]], ["c2", []], ["c3", ["D:\\api"]]]);
    held = null;
    release = null;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    release?.();
    ChatStoreService.release(context);
    localStorage.removeItem(Resources.chatGitRepositoriesStorageKey);
  });

  it("gives the Git view the shown chat's folder, then each folder its replies changed a file in, each once", async () => {
    await create();
    provide();

    await Wait.until(() => expect(GitFolder.roots()?.repositories()).toEqual(["D:\\repo", "D:\\repo\\src", "D:\\elsewhere"]));
    expect([scanned(), GitFolder.folder()]).toEqual([["D:\\repo", "D:\\repo\\src", "D:\\elsewhere"], "D:\\repo"]);
  });

  it("asks again when the shown chat's running reply changes a file, and not for a detail that changes none or another reply's", async () => {
    await create();
    provide();
    await Wait.until(() => expect(asks()).toBe(1));
    context.emit(EventName.MessageCreated, running.toJson());
    folders.set("c1", ["D:\\api"]);

    context.emit(EventName.DetailAppended, new DetailEventPayload("r9", said).toJson());
    context.emit(EventName.DetailAppended, new DetailEventPayload("r8", written).toJson());
    const quiet = asks();
    context.emit(EventName.DetailUpdated, new DetailEventPayload("r9", written).toJson());

    await Wait.until(() => expect(GitFolder.roots()?.repositories()).toEqual(["D:\\repo", "D:\\api"]));
    expect([quiet, asks()]).toEqual([1, 2]);
  });

  it("asks once more for changes made while it was asking, and keeps the folders it has when an answer fails", async () => {
    await create();
    held = new DeferredResponse();
    provide();
    context.emit(EventName.MessageCreated, running.toJson());
    context.emit(EventName.DetailAppended, new DetailEventPayload("r9", written).toJson());
    context.emit(EventName.DetailUpdated, new DetailEventPayload("r9", written).toJson());
    const waiting = asks();
    const failed = held;
    held = null;

    failed.reject(new Error("The runtime stopped."));

    await Wait.until(() => expect(asks()).toBe(2));
    await Wait.until(() => expect(GitFolder.roots()?.repositories()).toEqual(["D:\\repo", "D:\\repo\\src", "D:\\elsewhere"]));
    expect(waiting).toBe(1);
  });

  it("asks again after a resync and after the shown chat is rewound, not after another chat is", async () => {
    await create();
    provide();
    await Wait.until(() => expect(asks()).toBe(1));

    context.emit(EventName.ConversationRewound, new ConversationRewoundPayload("c2", 0).toJson());
    const other = asks();
    context.emit(EventName.ConversationRewound, new ConversationRewoundPayload("c1", 0).toJson());
    await Wait.until(() => expect(asks()).toBe(2));
    context.emit(EventName.StateResyncRequested, null);

    await Wait.until(() => expect(asks()).toBe(3));
    expect(other).toBe(1);
  });

  it("keeps each chat's chosen repository when another chat is shown, and shows it again after a restart", async () => {
    await create();
    provide();
    await Wait.until(() => expect(GitFolder.folder()).toBe("D:\\repo"));
    GitFolder.roots()?.choose("D:\\elsewhere");
    const chosen = GitFolder.folder();

    await store.conversationInView("c2");
    await Wait.until(() => expect(GitFolder.folder()).toBe("D:\\repo"));
    const switched = kept();
    await store.conversationInView("c1");
    const back = GitFolder.folder();
    release?.();
    release = null;
    provide();

    expect([chosen, switched, back, GitFolder.folder()]).toEqual(["D:\\elsewhere", JSON.stringify({ c1: "D:\\elsewhere" }), "D:\\elsewhere", "D:\\elsewhere"]);
  });

  it("shows a kept choice while the roots are scanned, keeps the shown chat's choice when the window hides, and drops a kept entry it can't read", async () => {
    localStorage.setItem(Resources.chatGitRepositoriesStorageKey, JSON.stringify({ c1: "D:\\gone", c4: 5 }));
    await create();
    provide();
    const scanning = GitFolder.folder();
    await Wait.until(() => expect(GitFolder.folder()).toBe("D:\\repo"));
    GitFolder.roots()?.choose("D:\\repo\\src");

    globalThis.dispatchEvent(new Event(Resources.pageHideEvent));

    expect([scanning, kept()]).toEqual(["D:\\gone", JSON.stringify({ c1: "D:\\repo\\src" })]);
  });

  it("goes on showing the choice when the window's storage refuses it", async () => {
    await create();
    provide();
    await Wait.until(() => expect(GitFolder.folder()).toBe("D:\\repo"));
    GitFolder.roots()?.choose("D:\\elsewhere");
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("The quota is full.", "QuotaExceededError");
    });

    globalThis.dispatchEvent(new Event(Resources.pageHideEvent));

    expect([kept(), GitFolder.folder()]).toEqual([null, "D:\\elsewhere"]);
  });

  it("reads a kept choice it can't parse as none", async () => {
    localStorage.setItem(Resources.chatGitRepositoriesStorageKey, "{");
    await create();
    provide();

    await Wait.until(() => expect(GitFolder.folder()).toBe("D:\\repo"));
  });

  it("gives no root while no chat is shown, only the written folders for a chat with no folder, and stops following once released", async () => {
    await create(null);
    provide();
    const none = [GitFolder.roots()?.repositories(), GitFolder.folder()];
    const unasked = asks();
    await store.conversationInView("c3");
    await Wait.until(() => expect(GitFolder.roots()?.repositories()).toEqual(["D:\\api"]));
    release?.();
    release = null;

    context.emit(EventName.StateResyncRequested, null);

    expect([none, unasked, asks(), GitFolder.roots()]).toEqual([[[], null], 0, 1, null]);
  });
});
