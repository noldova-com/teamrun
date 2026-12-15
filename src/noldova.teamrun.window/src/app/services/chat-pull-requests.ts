/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { computed, type Signal, signal, untracked, type WritableSignal } from "@angular/core";

import "@noldova/context.core";
import { JsonException } from "@noldova/context.json";
import { type IWindowPartContext, RuntimeRequestException } from "@noldova/desktop.window";
import { GitHubNames } from "@noldova/git.github.protocol";
import { HostSignIn, ReferenceState, SignInState } from "@noldova/git.hosting.protocol";
import { GitChanged, GitFolderParams, GitNames, GitRepositoryScan, GitStatus, ProtocolException as GitProtocolException, ScanEnd } from "@noldova/git.protocol";
import { ChatIdParams, ChatRewoundPayload, ChatWrittenFolders, ChatWrittenFoldersParams, CreatedPullRequest, CreatedPullRequestList, EventName, Message,
  MethodName, ProtocolException } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { TeammateSourceState } from "../enums/teammate-source-state";
import type { ChatPullRequest } from "../models/chat-pull-request";
import { ChatPullRequestList } from "../models/chat-pull-request-list";
import { ChatPullRequestsEntry } from "../models/chat-pull-requests-entry";
import { CreatedPullRequestChange } from "../models/created-pull-request-change";
import { PullRequestBranch } from "../models/pull-request-branch";
import { ChatStoreService } from "./chat-store.service";
import { EngineResync } from "./engine-resync";
import { GitHubReferenceLinks } from "./github-reference-links";
import { PullRequestWatch } from "./pull-request-watch";

export class ChatPullRequests {
  private static readonly lists: WeakMap<IWindowPartContext, ChatPullRequests> = new WeakMap();
  private static readonly stateOrder: readonly ReferenceState[] = [ReferenceState.Open, ReferenceState.Draft, ReferenceState.Merged, ReferenceState.Closed,
    ReferenceState.ClosedDone, ReferenceState.ClosedNotPlanned];

  private readonly context: IWindowPartContext;
  private readonly foldersOf: (chatId: string) => readonly string[];
  private readonly watch: PullRequestWatch;
  private readonly access: WritableSignal<TeammateSourceState> = signal(TeammateSourceState.Reading);
  private readonly accessFailure: WritableSignal<string | null> = signal(null);
  private readonly createdFailure: WritableSignal<string | null> = signal(null);
  private readonly entries: Map<string, ChatPullRequestsEntry> = new Map();
  private readonly roots: Map<string, Promise<string | null>> = new Map();
  private readonly branchReads: Map<string, Promise<PullRequestBranch | null>> = new Map();
  private readonly releases: readonly (() => void)[];
  private created: ReadonlyMap<string, readonly CreatedPullRequest[]> = new Map();
  private createdRead: Promise<void> | null = null;
  private createdReading: number = 0;
  private createdChanges: CreatedPullRequestChange[] | null = null;
  private accessRead: number = 0;

  public constructor(context: IWindowPartContext, foldersOf: (chatId: string) => readonly string[], watch: PullRequestWatch) {
    this.context = context;
    this.foldersOf = foldersOf;
    this.watch = watch;
    this.releases = [
      context.onEvent(Resources.formatQualifiedName(EventName.MessageUpdated), t => this.onMessage(Message.fromJson(t))),
      context.onEvent(Resources.formatQualifiedName(EventName.PullRequestCreated), t => this.onChanged(CreatedPullRequest.fromJson(t), false)),
      context.onEvent(Resources.formatQualifiedName(EventName.PullRequestReleased), t => this.onChanged(CreatedPullRequest.fromJson(t), true)),
      context.onEvent(Resources.formatQualifiedName(EventName.ChatRewound), t => this.refreshWhole(ChatRewoundPayload.fromJson(t).chatId)),
      context.onEvent(Resources.formatQualifiedName(EventName.ChatDeleted), t => this.forget(ChatIdParams.fromJson(t).chatId)),
      context.onEvent(GitNames.changedEvent, t => this.onGitChanged(GitChanged.fromJson(t).folder)),
      context.onEvent(GitHubNames.signInChangedEvent, t => this.onSignIn(HostSignIn.fromJson(t).state)),
      context.onDependencyChanged(t => this.onDependency(t)),
      EngineResync.on(context, () => this.refreshAll())
    ];
    void this.readAccessAsync();
  }

  public static of(context: IWindowPartContext): ChatPullRequests {
    const found = ChatPullRequests.lists.get(context);
    if (!Object.isUndefined(found))
      return found;
    const store = ChatStoreService.of(context);
    const lists = new ChatPullRequests(context, t => ChatPullRequests.chatFoldersOf(store, t), PullRequestWatch.of(context));
    ChatPullRequests.lists.set(context, lists);
    return lists;
  }

  public static release(context: IWindowPartContext): void {
    const lists = ChatPullRequests.lists.get(context);
    ChatPullRequests.lists.delete(context);
    if (!Object.isUndefined(lists))
      lists.stop();
    PullRequestWatch.release(context);
  }

  public static compare(a: ChatPullRequest, b: ChatPullRequest): number {
    const order = ChatPullRequests.stateOrder.indexOf(a.item.state) - ChatPullRequests.stateOrder.indexOf(b.item.state);
    return order !== 0 ? order : b.item.createdAt - a.item.createdAt;
  }

  public follow(chatId: string): Signal<ChatPullRequestList> {
    let entry = this.entries.get(chatId);
    if (Object.isUndefined(entry)) {
      entry = new ChatPullRequestsEntry(chatId);
      this.entries.set(chatId, entry);
      void this.refreshAsync(entry, null);
    }
    entry.holders++;
    const followed = entry;
    return computed(() => this.listOf(followed));
  }

  public unfollow(chatId: string): void {
    const entry = this.entries.get(chatId);
    if (Object.isUndefined(entry) || --entry.holders > 0)
      return;
    this.drop(entry);
  }

  public checkFolders(chatId: string): void {
    const key = this.foldersOf(chatId).join(Resources.pullRequestFolderKeySeparator);
    const entry = this.entries.get(chatId);
    if (!Object.isUndefined(entry) && !Object.isNull(entry.folderKey) && entry.folderKey !== key)
      untracked(() => this.refreshWhole(chatId));
  }

  public stop(): void {
    for (const release of this.releases)
      release();
    for (const entry of [...this.entries.values()])
      this.drop(entry);
  }

  private static chatFoldersOf(store: ChatStoreService, chatId: string): readonly string[] {
    const folder = store.folderOf(chatId);
    const chat = store.conversation(chatId);
    return [...Object.isNull(folder) ? [] : [folder], ...Object.isNull(chat) ? [] : chat.extraFolders];
  }

  private listOf(entry: ChatPullRequestsEntry): ChatPullRequestList {
    const access = this.access();
    const repositories = entry.repositories();
    if (access !== TeammateSourceState.Shown)
      return new ChatPullRequestList(access, [], repositories, this.accessFailure());
    if (!entry.sourced())
      return new ChatPullRequestList(TeammateSourceState.Reading, [], repositories);
    const reads = entry.reads().map(t => t());
    const items = new Map<string, ChatPullRequest>();
    for (const read of reads)
      if (!Object.isNull(read) && !Object.isNull(read.pullRequest) && !items.has(read.pullRequest.item.url))
        items.set(read.pullRequest.item.url, read.pullRequest);
    const sorted = [...items.values()].sort((a, b) => ChatPullRequests.compare(a, b));
    const failure = ChatPullRequests.failureOf([...entry.failures(), ...ChatPullRequests.listed(this.createdFailure()),
      ...reads.flatMap(t => Object.isNull(t) ? [] : ChatPullRequests.listed(t.failure))]);
    if (reads.some(t => Object.isNull(t)) && sorted.length === 0)
      return new ChatPullRequestList(TeammateSourceState.Reading, [], repositories);
    if (sorted.length === 0 && !Object.isNull(failure))
      return new ChatPullRequestList(TeammateSourceState.Failed, [], repositories, failure);
    return new ChatPullRequestList(TeammateSourceState.Shown, sorted, repositories, failure);
  }

  private static failureOf(failures: readonly string[]): string | null {
    return failures.length === 0 ? null : [...new Set(failures)].join(Resources.chatPullRequestFailureSeparator);
  }

  private static listed(failure: string | null): readonly string[] {
    return Object.isNull(failure) ? [] : [failure];
  }

  private onMessage(message: Message): void {
    if (!Object.isNull(message.endedAt) && this.entries.has(message.chatId))
      this.refresh(message.chatId, message.id);
  }

  private onChanged(pullRequest: CreatedPullRequest, isReleased: boolean): void {
    const change = new CreatedPullRequestChange(pullRequest, isReleased);
    this.createdChanges?.push(change);
    this.created = change.applyTo(this.created);
    this.refresh(pullRequest.chatId, null);
  }

  private onGitChanged(folder: string): void {
    for (const entry of this.entries.values())
      if (entry.repositories().includes(folder))
        void this.refreshAsync(entry, null);
  }

  private onSignIn(state: SignInState): void {
    if (state !== SignInState.Waiting)
      void this.readAccessAsync();
  }

  private onDependency(moduleId: string): void {
    if (moduleId === GitNames.moduleId || moduleId === GitHubNames.moduleId) {
      this.roots.clear();
      void this.readAccessAsync();
      this.refreshAll();
    }
  }

  private refresh(chatId: string, messageId: string | null): void {
    const entry = this.entries.get(chatId);
    if (!Object.isUndefined(entry))
      void this.refreshAsync(entry, messageId);
  }

  private refreshWhole(chatId: string): void {
    const entry = this.entries.get(chatId);
    if (Object.isUndefined(entry))
      return;
    entry.written = null;
    void this.refreshAsync(entry, null);
  }

  private refreshAll(): void {
    this.createdRead = null;
    for (const entry of this.entries.values()) {
      entry.written = null;
      void this.refreshAsync(entry, null);
    }
  }

  private forget(chatId: string): void {
    const entry = this.entries.get(chatId);
    if (!Object.isUndefined(entry))
      this.drop(entry);
  }

  private drop(entry: ChatPullRequestsEntry): void {
    entry.reading++;
    for (const branch of entry.branches())
      this.watch.unfollow(branch);
    entry.branches.set([]);
    entry.reads.set([]);
    this.entries.delete(entry.chatId);
  }

  private async readAccessAsync(): Promise<void> {
    const read = ++this.accessRead;
    let state: TeammateSourceState;
    let failure: string | null = null;
    const hasGit = this.context.isDependencyActive(GitNames.moduleId);
    const hasGitHub = this.context.isDependencyActive(GitHubNames.moduleId);
    if (!hasGit || !hasGitHub) {
      state = TeammateSourceState.ModuleMissing;
      failure = Resources.formatChatPullRequestsModuleMissing(hasGit, hasGitHub);
    }
    else
      try {
        const signIn = HostSignIn.fromJson(await this.context.requestAsync(GitHubNames.readSignInMethod, null));
        state = signIn.state === SignInState.SignedIn ? TeammateSourceState.Shown : TeammateSourceState.SignedOut;
      }
      catch (error) {
        if (!ChatPullRequests.isReadFailure(error))
          throw error;
        state = TeammateSourceState.Failed;
        failure = error.message;
      }
    if (read !== this.accessRead)
      return;
    this.accessFailure.set(failure);
    this.access.set(state);
  }

  private async refreshAsync(entry: ChatPullRequestsEntry, messageId: string | null): Promise<void> {
    const reading = ++entry.reading;
    const failures: string[] = [];
    const written = await this.readWrittenAsync(entry, messageId, failures);
    await this.readCreatedAsync();
    if (reading !== entry.reading)
      return;
    entry.written = written;
    const own = this.foldersOf(entry.chatId);
    entry.folderKey = own.join(Resources.pullRequestFolderKeySeparator);
    const folders = [...new Set([...own, ...written])];
    const repositories: string[] = [];
    for (const folder of folders) {
      if (repositories.some(t => ChatPullRequests.isWithin(folder, t)))
        continue;
      const root = await this.rootOfAsync(folder, failures);
      if (!Object.isNull(root) && !repositories.includes(root))
        repositories.push(root);
    }
    const branches = new Map<string, PullRequestBranch>();
    for (const repository of repositories) {
      const branch = await this.branchOfAsync(repository, failures);
      if (!Object.isNull(branch))
        branches.set(branch.key, branch);
    }
    for (const created of this.created.get(entry.chatId) ?? []) {
      const branch = new PullRequestBranch(created.host, created.path, created.branch);
      branches.set(branch.key, branch);
    }
    if (reading !== entry.reading)
      return;
    this.followBranches(entry, [...branches.values()]);
    entry.repositories.set(repositories);
    entry.failures.set(failures);
    entry.sourced.set(true);
  }

  private followBranches(entry: ChatPullRequestsEntry, branches: readonly PullRequestBranch[]): void {
    const previous = entry.branches();
    const reads = branches.map(t => this.watch.follow(t));
    for (const branch of previous)
      this.watch.unfollow(branch);
    entry.branches.set(branches);
    entry.reads.set(reads);
  }

  private async readWrittenAsync(entry: ChatPullRequestsEntry, messageId: string | null, failures: string[]): Promise<readonly string[]> {
    const known = entry.written;
    const asked = Object.isNull(known) ? null : messageId;
    if (!Object.isNull(known) && Object.isNull(asked))
      return known;
    try {
      const folders = ChatWrittenFolders.fromJson(await this.context.requestAsync(Resources.formatQualifiedName(MethodName.ChatWrittenFolders),
        new ChatWrittenFoldersParams(entry.chatId, asked).toJson())).folders;
      return Object.isNull(known) ? folders : [...new Set([...known, ...folders])];
    }
    catch (error) {
      if (!ChatPullRequests.isReadFailure(error))
        throw error;
      failures.push(this.logged(Resources.formatChatPullRequestFoldersUnread(error.message)));
      return known ?? [];
    }
  }

  private readCreatedAsync(): Promise<void> {
    this.createdRead ??= this.listCreatedAsync();
    return this.createdRead;
  }

  private async listCreatedAsync(): Promise<void> {
    const reading = ++this.createdReading;
    const changes: CreatedPullRequestChange[] = [];
    this.createdChanges = changes;
    try {
      const list = CreatedPullRequestList.fromJson(await this.context.requestAsync(Resources.formatQualifiedName(MethodName.CreatedPullRequestList), null));
      if (reading !== this.createdReading)
        return;
      const created = new Map<string, CreatedPullRequest[]>();
      for (const pullRequest of list.pullRequests)
        created.set(pullRequest.chatId, [...created.get(pullRequest.chatId) ?? [], pullRequest]);
      this.created = changes.reduce<ReadonlyMap<string, readonly CreatedPullRequest[]>>((t, change) => change.applyTo(t), created);
      this.createdChanges = null;
      this.createdFailure.set(null);
    }
    catch (error) {
      const isNewest = reading === this.createdReading;
      if (isNewest) {
        this.createdRead = null;
        this.createdChanges = null;
      }
      if (!ChatPullRequests.isReadFailure(error))
        throw error;
      if (!isNewest)
        return;
      this.createdFailure.set(this.logged(Resources.formatCreatedPullRequestsUnread(error.message)));
    }
  }

  private async rootOfAsync(folder: string, failures: string[]): Promise<string | null> {
    let root = this.roots.get(folder);
    if (Object.isUndefined(root)) {
      root = this.scanAsync(folder);
      this.roots.set(folder, root);
    }
    try {
      return await root;
    }
    catch (error) {
      this.roots.delete(folder);
      if (!ChatPullRequests.isReadFailure(error))
        throw error;
      failures.push(this.logged(Resources.formatChatRepositoryUnread(folder, error.message)));
      return null;
    }
  }

  private async scanAsync(folder: string): Promise<string | null> {
    if (!this.context.isDependencyActive(GitNames.moduleId))
      return null;
    const scan = GitRepositoryScan.fromJson(await this.context.requestAsync(GitNames.scanRepositoriesMethod, new GitFolderParams(folder).toJson()));
    return scan.end === ScanEnd.Repository ? scan.repositories[0] ?? folder : null;
  }

  private async branchOfAsync(repository: string, failures: string[]): Promise<PullRequestBranch | null> {
    let read = this.branchReads.get(repository);
    if (Object.isUndefined(read)) {
      read = this.readBranchAsync(repository).finally(() => this.branchReads.delete(repository));
      this.branchReads.set(repository, read);
    }
    try {
      return await read;
    }
    catch (error) {
      if (!ChatPullRequests.isReadFailure(error))
        throw error;
      failures.push(this.logged(Resources.formatChatBranchUnread(repository, error.message)));
      return null;
    }
  }

  private async readBranchAsync(repository: string): Promise<PullRequestBranch | null> {
    const status = GitStatus.fromJson(await this.context.requestAsync(GitNames.statusMethod, new GitFolderParams(repository).toJson()));
    const home = GitHubReferenceLinks.homeOf(status.remote);
    return Object.isNull(home) || Object.isNull(status.branch) ? null : new PullRequestBranch(Resources.gitHubReferenceHost, home, status.branch);
  }

  private logged(failure: string): string {
    this.context.log(failure);
    return failure;
  }

  private static isWithin(folder: string, root: string): boolean {
    return folder === root || folder.startsWith(`${root}/`) || folder.startsWith(`${root}\\`);
  }

  private static isReadFailure(error: unknown): error is Error {
    return error instanceof RuntimeRequestException || error instanceof JsonException || error instanceof GitProtocolException
      || error instanceof ProtocolException;
  }
}
