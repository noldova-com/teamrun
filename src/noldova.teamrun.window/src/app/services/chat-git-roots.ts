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
import { GitChanged, GitFolderParams, GitNames, GitRepositoryScan, GitStatus, ScanEnd } from "@noldova/git.protocol";
import { GitFolder } from "@noldova/git.window";
import { ChatWrittenFolders, ChatWrittenFoldersParams, ChatRewoundPayload, DetailEventPayload, EventName, FileChangeReader, MethodName, Organization }
  from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { FolderPlace } from "../models/folder-place";
import { ChatStoreService } from "./chat-store.service";

export class ChatGitRoots {
  private static readonly fileChanges: FileChangeReader = new FileChangeReader();

  public readonly roots: Signal<readonly string[]>;
  public readonly chosen: WritableSignal<string | null>;
  private readonly context: IWindowPartContext;
  private readonly store: ChatStoreService;
  private readonly written: WritableSignal<ReadonlyMap<string, readonly string[]>> = signal(new Map());
  private readonly repositories: WritableSignal<ReadonlyMap<string, boolean>> = signal(new Map());
  private readonly committed: WritableSignal<ReadonlySet<string>> = signal(new Set());
  private readonly uncommitted: Set<string> = new Set();
  private readonly subscriptions: readonly (() => void)[];
  private readonly hidden: () => void = () => this.keepShown();
  private watched: string | null = null;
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
      context.onEvent(GitNames.changedEvent, t => void this.onGitChangedAsync(GitChanged.fromJson(t).folder)),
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
    const own = this.ownFolderOf(chatId);
    const written = [...this.written().get(chatId) ?? []].reverse().filter(t => t !== folder || t === own || this.repositories().get(t) === true);
    const all = [...new Set([...written, ...(Object.isNull(folder) ? [] : [folder]), ...this.store.conversation(chatId)?.extraFolders ?? []])];
    return Object.isNull(own) || this.committed().has(own) ? all : all.filter(t => !FolderPlace.isWithin(t, own) || this.committed().has(t));
  }

  private ownFolderOf(chatId: string): string | null {
    const own = this.store.conversation(chatId)?.ownFolder ?? null;
    return own === this.store.folderOf(chatId) ? own : null;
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
    const own = this.ownFolderOf(chatId);
    await this.followAsync(own);
    if (!Object.isNull(folder) && Object.isNull(own) && folders?.includes(folder) === true && (Object.isNull(messageId) || !this.repositories().has(folder)))
      await this.scanAsync(folder);
    if (!Object.isNull(folders))
      this.written.set(new Map(this.written()).set(chatId, Object.isNull(messageId) ? folders
        : [...(this.written().get(chatId) ?? []).filter(t => !folders.includes(t)), ...folders]));
    if (!Object.isNull(own))
      await this.readInsideAsync(own, folders ?? [], !Object.isNull(messageId));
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

  private async readInsideAsync(own: string, folders: readonly string[], readsAgain: boolean): Promise<void> {
    for (const folder of folders)
      if (folder !== own && FolderPlace.isWithin(folder, own) && !this.committed().has(own) && (readsAgain || !this.uncommitted.has(folder)))
        await this.readCommitAsync(folder);
  }

  private async onGitChangedAsync(folder: string): Promise<void> {
    if (folder === this.watched)
      await this.readCommitAsync(folder);
  }

  private async followAsync(own: string | null): Promise<void> {
    const previous = this.watched;
    if (previous === own)
      return;
    this.watched = own;
    for (const [method, target] of [[GitNames.unwatchMethod, previous], [GitNames.watchMethod, own]] as const)
      if (!Object.isNull(target))
        await this.context.requestAsync(method, new GitFolderParams(target).toJson())
          .catch((error: unknown) => this.context.log(Resources.formatChatFolderUnwatched(target, String(error))));
    if (!Object.isNull(own))
      await this.readCommitAsync(own);
  }

  private async readCommitAsync(folder: string): Promise<void> {
    if (this.committed().has(folder))
      return;
    try {
      const status = GitStatus.fromJson(await this.context.requestAsync(GitNames.statusMethod, new GitFolderParams(folder).toJson()));
      if (!Object.isNull(status.head))
        this.committed.update(t => new Set([...t, folder]));
      else
        this.uncommitted.add(folder);
    }
    catch {
      this.uncommitted.add(folder);
    }
  }

  private stop(): void {
    void this.followAsync(null);
    for (const unsubscribe of this.subscriptions)
      unsubscribe();
    globalThis.removeEventListener(Resources.pageHideEvent, this.hidden);
    this.keepShown();
  }
}
