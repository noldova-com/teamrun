/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { computed, linkedSignal, signal, type Signal, type WritableSignal } from "@angular/core";
import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import type { IWindowPartContext } from "@noldova/desktop.window";
import { GitFolderParams, GitNames, GitRepositoryScan, ScanEnd } from "@noldova/git.protocol";
import { GitFolder } from "@noldova/git.window";
import { ChatWrittenFolders, ChatWrittenFoldersParams, ChatRewoundPayload, DetailEventPayload, EventName, FileChangeReader, MethodName, Organization }
  from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { ChatStoreService } from "./chat-store.service";

export class ChatGitRoots {
  private static readonly fileChanges: FileChangeReader = new FileChangeReader();

  public readonly roots: Signal<readonly string[]>;
  public readonly chosen: WritableSignal<string | null>;
  private readonly context: IWindowPartContext;
  private readonly store: ChatStoreService;
  private readonly written: WritableSignal<ReadonlyMap<string, readonly string[]>> = signal(new Map());
  private readonly repositories: WritableSignal<ReadonlyMap<string, boolean>> = signal(new Map());
  private readonly subscriptions: readonly (() => void)[];
  private readonly hidden: () => void = () => this.keepShown();
  private loading: boolean = false;
  private again: boolean = false;
  private againReply: string | null = null;

  private constructor(context: IWindowPartContext, store: ChatStoreService) {
    this.context = context;
    this.store = store;
    this.roots = computed(() => this.rootsOf(store.shownConversationId()));
    this.chosen = linkedSignal<string | null, string | null>({
      source: store.shownConversationId,
      computation: (chatId, previous) => {
        if (!Object.isUndefined(previous))
          ChatGitRoots.keep(previous.source, previous.value);
        return Object.isNull(chatId) ? null : ChatGitRoots.read().get(chatId) ?? null;
      }
    });
    this.subscriptions = [
      store.onShownConversationChanged(t => this.load(t, null)),
      this.on(EventName.StateResyncRequested, () => this.load(store.shownConversationId(), null)),
      this.on(EventName.OrganizationChanged, t => this.reloadIfIn(Organization.fromJson(t).id)),
      this.on(EventName.ChatRewound, t => this.reloadIfShown(ChatRewoundPayload.fromJson(t).chatId)),
      ...[EventName.DetailAppended, EventName.DetailUpdated].map(t => this.on(t, u => this.note(DetailEventPayload.fromJson(u))))
    ];
    globalThis.addEventListener(Resources.pageHideEvent, this.hidden);
    this.load(store.shownConversationId(), null);
  }

  public static provide(context: IWindowPartContext, store: ChatStoreService): () => void {
    const roots = new ChatGitRoots(context, store);
    const release = GitFolder.provideRoots(context, roots.roots, roots.chosen);
    return () => {
      release();
      roots.stop();
    };
  }

  private static read(): ReadonlyMap<string, string> {
    let value: unknown;
    try {
      value = JSON.parse(globalThis.localStorage.getItem(Resources.chatGitRepositoriesStorageKey) ?? "{}");
    }
    catch {
      return new Map();
    }
    const chosen = new Map<string, string>();
    if (Object.isPlainObject(value))
      for (const [chatId, folder] of Object.entries(value))
        if (Object.isString(folder))
          chosen.set(chatId, folder);
    return chosen;
  }

  private static keep(chatId: string | null, folder: string | null): void {
    if (Object.isNull(chatId))
      return;
    const chosen = new Map(ChatGitRoots.read());
    if (Object.isNull(folder))
      chosen.delete(chatId);
    else
      chosen.set(chatId, folder);
    try {
      globalThis.localStorage.setItem(Resources.chatGitRepositoriesStorageKey, JSON.stringify(Object.fromEntries(chosen)));
    }
    catch {
      return;
    }
  }

  private rootsOf(chatId: string | null): readonly string[] {
    if (Object.isNull(chatId))
      return [];
    const folder = this.store.folderOf(chatId);
    const written = [...this.written().get(chatId) ?? []].reverse().filter(t => t !== folder || this.repositories().get(t) === true);

    return [...new Set([...written, ...(Object.isNull(folder) ? [] : [folder]), ...this.store.conversation(chatId)?.extraFolders ?? []])];
  }

  private keepShown(): void {
    ChatGitRoots.keep(this.store.shownConversationId(), this.chosen());
  }

  private on(name: EventName, handler: (payload: JsonValue) => void): () => void {
    return this.context.onEvent(Resources.formatQualifiedName(name), handler);
  }

  private reloadIfShown(chatId: string): void {
    if (chatId === this.store.shownConversationId())
      this.load(chatId, null);
  }

  private reloadIfIn(organizationId: string): void {
    const chatId = this.store.shownConversationId();
    const chat = Object.isNull(chatId) ? null : this.store.conversation(chatId);
    if (!Object.isNull(chat) && ChatStoreService.organizationIdOf(chat) === organizationId)
      this.load(chatId, null);
  }

  private note(payload: DetailEventPayload): void {
    const chatId = this.store.shownConversationId();
    if (this.store.runningReplyOf(chatId)?.id === payload.messageId && ChatGitRoots.fileChanges.editsIn([payload.detail]).length > 0)
      this.load(chatId, payload.messageId);
  }

  private load(chatId: string | null, messageId: string | null): void {
    if (Object.isNull(chatId))
      return;
    if (this.loading) {
      this.againReply = !this.again || this.againReply === messageId ? messageId : null;
      this.again = true;
      return;
    }
    void this.loadAsync(chatId, messageId);
  }

  private async loadAsync(chatId: string, messageId: string | null): Promise<void> {
    this.loading = true;
    const folders = await this.readAsync(chatId, messageId);
    const folder = this.store.folderOf(chatId);
    if (!Object.isNull(folder) && folders?.includes(folder) === true && (Object.isNull(messageId) || !this.repositories().has(folder)))
      await this.scanAsync(folder);
    if (!Object.isNull(folders))
      this.written.set(new Map(this.written()).set(chatId, Object.isNull(messageId) ? folders
        : [...(this.written().get(chatId) ?? []).filter(t => !folders.includes(t)), ...folders]));
    this.loading = false;
    if (this.again) {
      this.again = false;
      this.load(this.store.shownConversationId(), this.againReply);
    }
  }

  private async readAsync(chatId: string, messageId: string | null): Promise<readonly string[] | null> {
    await this.store.historyReadAsync(chatId);
    try {
      return ChatWrittenFolders.fromJson(await this.context.requestAsync(Resources.formatQualifiedName(MethodName.ChatWrittenFolders),
        new ChatWrittenFoldersParams(chatId, messageId, true).toJson())).folders;
    }
    catch {
      return null;
    }
  }

  private async scanAsync(folder: string): Promise<void> {
    try {
      const scan = GitRepositoryScan.fromJson(await this.context.requestAsync(GitNames.scanRepositoriesMethod, new GitFolderParams(folder).toJson()));
      this.repositories.set(new Map(this.repositories()).set(folder, scan.end === ScanEnd.Repository));
    }
    catch {
      return;
    }
  }

  private stop(): void {
    for (const unsubscribe of this.subscriptions)
      unsubscribe();
    globalThis.removeEventListener(Resources.pageHideEvent, this.hidden);
    this.keepShown();
  }
}
