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
import { HostingProtocolException, ReferenceState } from "@noldova/git.hosting.protocol";
import { GitChanged, GitFolderParams, GitNames, GitRepositoryScan, GitStatus, ProtocolException as GitProtocolException, ScanEnd } from "@noldova/git.protocol";
import { ChatIdParams, ChatRewoundPayload, ChatWrittenFolders, ChatWrittenFoldersParams, CreatedPullRequest, CreatedPullRequestList, EventName, Message,
  MethodName, ProtocolException } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { TeammateSourceState } from "../enums/teammate-source-state";
import type { ChatPullRequest } from "../models/chat-pull-request";
import { ChatPullRequestList } from "../models/chat-pull-request-list";
import { ChatPullRequestsEntry } from "../models/chat-pull-requests-entry";
import { CreatedPullRequestChange } from "../models/created-pull-request-change";
import { FollowedBranch } from "../models/followed-branch";
import { PullRequestBranch } from "../models/pull-request-branch";
import { SourceFailure } from "../models/source-failure";
import { ChatOpenPullRequests } from "./chat-open-pull-requests";
import { ChatStoreService } from "./chat-store.service";
import { EngineResync } from "./engine-resync";
import { GitHubAccount } from "./github-account";
import { GitHubReferenceLinks } from "./github-reference-links";
import { PullRequestAccess } from "./pull-request-access";
import { PullRequestActings } from "./pull-request-actings";
import { PullRequestWatch } from "./pull-request-watch";
import { RepositoryOrigins } from "./repository-origins";
import { TeammateOpenIssues } from "./teammate-open-issues";
import { TeammateOpenPullRequests } from "./teammate-open-pull-requests";

export class ChatPullRequests {
  private static readonly lists: WeakMap<IWindowPartContext, ChatPullRequests> = new WeakMap();
  private static readonly stateOrder: readonly ReferenceState[] = [ReferenceState.Open, ReferenceState.Draft, ReferenceState.Merged, ReferenceState.Closed,
    ReferenceState.ClosedDone, ReferenceState.ClosedNotPlanned];

  private readonly context: IWindowPartContext;
  private readonly foldersOf: (chatId: string) => readonly string[];
  private readonly watch: PullRequestWatch;
  private readonly access: PullRequestAccess;
  private readonly origins: RepositoryOrigins;
  private readonly createdFailure: WritableSignal<string | null> = signal(null);
  private readonly entries: Map<string, ChatPullRequestsEntry> = new Map();
  private readonly roots: Map<string, Promise<string | null>> = new Map();
  private readonly branchReads: Map<string, Promise<PullRequestBranch | null>> = new Map();
  private readonly releases: readonly (() => void)[];
  private created: ReadonlyMap<string, readonly CreatedPullRequest[]> = new Map();
  private createdRead: Promise<void> | null = null;
  private createdReading: number = 0;
  private createdChanges: CreatedPullRequestChange[] | null = null;

  public constructor(context: IWindowPartContext, foldersOf: (chatId: string) => readonly string[], watch: PullRequestWatch) {
    this.context = context;
    this.foldersOf = foldersOf;
    this.watch = watch;
    this.access = new PullRequestAccess(context);
    this.origins = new RepositoryOrigins(context);
    this.releases = [
      context.onEvent(Resources.formatQualifiedName(EventName.MessageUpdated), t => this.onMessage(Message.fromJson(t))),
      context.onEvent(Resources.formatQualifiedName(EventName.PullRequestCreated), t => this.onChanged(CreatedPullRequest.fromJson(t), false)),
      context.onEvent(Resources.formatQualifiedName(EventName.PullRequestReleased), t => this.onChanged(CreatedPullRequest.fromJson(t), true)),
      context.onEvent(Resources.formatQualifiedName(EventName.ChatRewound), t => this.refreshWhole(ChatRewoundPayload.fromJson(t).chatId)),
      context.onEvent(Resources.formatQualifiedName(EventName.ChatDeleted), t => this.forget(ChatIdParams.fromJson(t).chatId)),
      context.onEvent(GitNames.changedEvent, t => this.onGitChanged(GitChanged.fromJson(t).folder)),
      context.onDependencyChanged(t => this.onDependency(t)),
      GitHubAccount.of(context).onSignIn(() => this.onSignIn()),
      EngineResync.on(context, () => this.refreshAll())
    ];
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
    TeammateOpenIssues.release(context);
    TeammateOpenPullRequests.release(context);
    ChatOpenPullRequests.release(context);
    PullRequestWatch.release(context);
    PullRequestActings.release(context);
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

  public readCreatedAgain(): void {
    for (const entry of this.entries.values())
      void this.refreshAsync(entry, null, Resources.createdFailureKey);
  }

  public checkFolders(chatId: string): void {
    const key = this.foldersOf(chatId).join(Resources.pullRequestFolderKeySeparator);
    const entry = this.entries.get(chatId);
    if (!Object.isUndefined(entry) && !Object.isNull(entry.folderKey) && entry.folderKey !== key)
      untracked(() => this.refreshWhole(chatId));
  }

  public stop(): void {
    this.access.stop();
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
    const access = this.access.state();
    const repositories = entry.repositories();
    if (access !== TeammateSourceState.Shown) {
      const unread = ChatPullRequests.listed(Resources.accessFailureKey, this.access.failure(), () => this.access.readAgain());
      return new ChatPullRequestList(access, [], repositories, [], unread, access === TeammateSourceState.Reading, [], unread);
    }
    if (!entry.sourced())
      return new ChatPullRequestList(TeammateSourceState.Reading, [], repositories, [], [], true);
    const items = new Map<string, ChatPullRequest>();
    const unreadHomes = [...entry.failures(), ...ChatPullRequests.listed(Resources.createdFailureKey, this.createdFailure(), () => this.readCreatedAgain())];
    const failures = [...unreadHomes];
    let isPending = !entry.isComplete();
    for (const { branch, read } of entry.followed()) {
      const answer = read();
      if (Object.isNull(answer)) {
        isPending = true;
        continue;
      }
      if (!Object.isNull(answer.pullRequest) && !items.has(answer.pullRequest.item.url))
        items.set(answer.pullRequest.item.url, answer.pullRequest);
      failures.push(...ChatPullRequests.listed(Resources.formatFailureKey(Resources.branchFailureSource, branch.key), answer.failure,
        () => this.watch.readAgain(branch)));
    }
    const sorted = [...items.values()].sort((a, b) => ChatPullRequests.compare(a, b));
    const branches = entry.followed().map(t => t.branch);
    const state = sorted.length > 0 ? TeammateSourceState.Shown : isPending ? TeammateSourceState.Reading
      : failures.length > 0 ? TeammateSourceState.Failed : TeammateSourceState.Shown;
    return new ChatPullRequestList(state, sorted, repositories, branches, failures, isPending, [...branches, ...entry.detached()], unreadHomes);
  }

  private static listed(key: string, failure: string | null, retry: () => void): readonly SourceFailure[] {
    return Object.isNull(failure) ? [] : [new SourceFailure(key, failure, retry)];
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

  private onSignIn(): void {
    this.origins.clear();
    for (const entry of this.entries.values())
      void this.refreshAsync(entry, null);
  }

  private onDependency(moduleId: string): void {
    if (moduleId === GitNames.moduleId || moduleId === GitHubNames.moduleId) {
      this.roots.clear();
      this.origins.clear();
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
    for (const { branch } of entry.followed())
      this.watch.unfollow(branch);
    entry.followed.set([]);
    this.entries.delete(entry.chatId);
  }

  private retry(entry: ChatPullRequestsEntry, key: string): void {
    if (this.entries.get(entry.chatId) === entry)
      void this.refreshAsync(entry, null, key);
  }

  private async refreshAsync(entry: ChatPullRequestsEntry, messageId: string | null, retried: string | null = null): Promise<void> {
    const reading = ++entry.reading;
    const kept = new Map(entry.failures().filter(t => !Object.isNull(retried) && t.key !== retried).map(t => [t.key, t]));
    if (Object.isNull(retried))
      entry.heads.clear();
    const failures: SourceFailure[] = [];
    const written = await this.readWrittenAsync(entry, messageId, failures, kept);
    if (Object.isNull(retried) || retried === Resources.createdFailureKey || !Object.isNull(this.createdRead))
      await this.readCreatedAsync();
    if (reading !== entry.reading)
      return;
    entry.written = written;
    const own = this.foldersOf(entry.chatId);
    entry.folderKey = own.join(Resources.pullRequestFolderKeySeparator);
    const folders = [...new Set([...own, ...Object.isNull(written) ? [] : written])];
    const repositories: string[] = [];
    for (const folder of folders) {
      if (repositories.some(t => ChatPullRequests.isWithin(folder, t)))
        continue;
      const root = await this.rootOfAsync(entry, folder, failures, kept);
      if (!Object.isNull(root) && !repositories.includes(root))
        repositories.push(root);
    }
    const heads: PullRequestBranch[] = [];
    for (const repository of repositories) {
      const branch = await this.branchOfAsync(entry, repository, failures, kept);
      if (!Object.isNull(branch))
        heads.push(branch);
    }
    const checkedOut = heads.filter(t => t.branch.length > 0);
    const detached = heads.filter(t => t.branch.length === 0);
    const recorded = (this.created.get(entry.chatId) ?? []).map(t => PullRequestBranch.recorded(t.host, t.path, t.branch, t.number));
    if (reading !== entry.reading)
      return;
    if (!entry.sourced())
      this.show(entry, repositories, [...checkedOut, ...recorded], detached, failures);
    const originals = await this.originalsOfAsync(checkedOut, failures, kept);
    if (reading !== entry.reading)
      return;
    this.show(entry, repositories, [...checkedOut, ...recorded, ...originals], detached, failures);
    entry.isComplete.set(true);
  }

  private show(entry: ChatPullRequestsEntry, repositories: readonly string[], branches: readonly PullRequestBranch[],
    detached: readonly PullRequestBranch[], failures: readonly SourceFailure[]): void {
    this.followBranches(entry, [...new Map(branches.map(t => [t.key, t])).values()]);
    entry.detached.set(detached);
    entry.repositories.set(repositories);
    entry.failures.set([...failures]);
    entry.sourced.set(true);
  }

  private async originalsOfAsync(branches: readonly PullRequestBranch[], failures: SourceFailure[],
    kept: ReadonlyMap<string, SourceFailure>): Promise<readonly PullRequestBranch[]> {
    const originals: PullRequestBranch[] = [];
    if (!this.context.isDependencyActive(GitHubNames.moduleId))
      return originals;
    for (const branch of branches) {
      const key = Resources.formatFailureKey(Resources.originFailureSource, branch.repository);
      if (failures.some(t => t.key === key) || ChatPullRequests.isHeld(key, failures, kept))
        continue;
      try {
        const original = await this.origins.originalOfAsync(branch);
        if (!Object.isNull(original))
          originals.push(original);
      }
      catch (error) {
        if (!ChatPullRequests.isReadFailure(error))
          throw error;
        failures.push(new SourceFailure(key, this.logged(Resources.formatForkOriginUnread(branch.path, error.message)), () => this.retryOrigin(key, branch)));
      }
    }
    return originals;
  }

  private retryOrigin(key: string, branch: PullRequestBranch): void {
    this.origins.forget(branch);
    for (const entry of this.entries.values())
      if (entry.failures().some(t => t.key === key))
        void this.refreshAsync(entry, null, key);
  }

  private followBranches(entry: ChatPullRequestsEntry, branches: readonly PullRequestBranch[]): void {
    const previous = entry.followed();
    entry.followed.set(branches.map(t => new FollowedBranch(t, this.watch.follow(t))));
    for (const { branch } of previous)
      this.watch.unfollow(branch);
  }

  private static isHeld(key: string, failures: SourceFailure[], kept: ReadonlyMap<string, SourceFailure>): boolean {
    const failure = kept.get(key);
    if (Object.isUndefined(failure))
      return false;
    failures.push(failure);
    return true;
  }

  private async readWrittenAsync(entry: ChatPullRequestsEntry, messageId: string | null, failures: SourceFailure[],
    kept: ReadonlyMap<string, SourceFailure>): Promise<readonly string[] | null> {
    const known = entry.written;
    const key = Resources.formatFailureKey(Resources.writtenFailureSource, entry.chatId);
    const asked = Object.isNull(known) ? null : messageId;
    if (ChatPullRequests.isHeld(key, failures, kept) || !Object.isNull(known) && Object.isNull(asked))
      return known;
    try {
      const folders = ChatWrittenFolders.fromJson(await this.context.requestAsync(Resources.formatQualifiedName(MethodName.ChatWrittenFolders),
        new ChatWrittenFoldersParams(entry.chatId, asked).toJson())).folders;
      return Object.isNull(known) ? folders : [...new Set([...known, ...folders])];
    }
    catch (error) {
      if (!ChatPullRequests.isReadFailure(error))
        throw error;
      failures.push(new SourceFailure(key, this.logged(Resources.formatChatPullRequestFoldersUnread(error.message)), () => {
        entry.written = null;
        this.retry(entry, key);
      }));
      return known;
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

  private async rootOfAsync(entry: ChatPullRequestsEntry, folder: string, failures: SourceFailure[],
    kept: ReadonlyMap<string, SourceFailure>): Promise<string | null> {
    const key = Resources.formatFailureKey(Resources.folderFailureSource, folder);
    if (ChatPullRequests.isHeld(key, failures, kept))
      return null;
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
      failures.push(new SourceFailure(key, this.logged(Resources.formatChatRepositoryUnread(folder, error.message)), () => this.retry(entry, key)));
      return null;
    }
  }

  private async scanAsync(folder: string): Promise<string | null> {
    if (!this.context.isDependencyActive(GitNames.moduleId))
      return null;
    const scan = GitRepositoryScan.fromJson(await this.context.requestAsync(GitNames.scanRepositoriesMethod, new GitFolderParams(folder).toJson()));
    return scan.end === ScanEnd.Repository ? scan.repositories[0] ?? folder : null;
  }

  private async branchOfAsync(entry: ChatPullRequestsEntry, repository: string, failures: SourceFailure[],
    kept: ReadonlyMap<string, SourceFailure>): Promise<PullRequestBranch | null> {
    const key = Resources.formatFailureKey(Resources.headFailureSource, repository);
    const known = entry.heads.get(repository);
    if (!Object.isUndefined(known))
      return known;
    if (ChatPullRequests.isHeld(key, failures, kept))
      return null;
    let read = this.branchReads.get(repository);
    if (Object.isUndefined(read)) {
      read = this.readBranchAsync(repository).finally(() => this.branchReads.delete(repository));
      this.branchReads.set(repository, read);
    }
    try {
      const branch = await read;
      entry.heads.set(repository, branch);
      return branch;
    }
    catch (error) {
      if (!ChatPullRequests.isReadFailure(error))
        throw error;
      failures.push(new SourceFailure(key, this.logged(Resources.formatChatBranchUnread(repository, error.message)), () => this.retry(entry, key)));
      return null;
    }
  }

  private async readBranchAsync(repository: string): Promise<PullRequestBranch | null> {
    const status = GitStatus.fromJson(await this.context.requestAsync(GitNames.statusMethod, new GitFolderParams(repository).toJson()));
    const home = GitHubReferenceLinks.homeOf(status.remote);
    return Object.isNull(home) ? null : new PullRequestBranch(Resources.gitHubReferenceHost, home, status.branch ?? String.empty);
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
      || error instanceof HostingProtocolException || error instanceof ProtocolException;
  }
}
