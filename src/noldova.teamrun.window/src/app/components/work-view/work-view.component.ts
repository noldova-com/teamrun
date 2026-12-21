/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, computed, DestroyRef, effect, inject, type Signal, signal, untracked, type WritableSignal } from "@angular/core";

import "@noldova/context.core";
import { JsonException } from "@noldova/context.json";
import { type IWindowPartContext, RuntimeRequestException, WindowPartTokens } from "@noldova/desktop.window";
import { GitHubLooks } from "@noldova/git.github.window";
import { CheckState, ReferenceState } from "@noldova/git.hosting.protocol";
import { DiffScope, DiffScopeKind, DiffTotals, GitChanged, GitDiffParams, GitNames, ProtocolException } from "@noldova/git.protocol";
import { NameOrder } from "@noldova/teamrun.protocol";
import { AvatarSize, ChoicePillsComponent, SelectOption, TooltipDirective } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import { TeammateSourceState } from "../../enums/teammate-source-state";
import { WorkScope } from "../../enums/work-scope";
import type { ChatPullRequest } from "../../models/chat-pull-request";
import { ChatPullRequestList } from "../../models/chat-pull-request-list";
import type { NumberedPullRequest } from "../../models/numbered-pull-request";
import type { OpenPullRequestList } from "../../models/open-pull-request-list";
import { RepositoryLines } from "../../models/repository-lines";
import { SourceFailure } from "../../models/source-failure";
import { WorkGroup } from "../../models/work-group";
import { ChatOpenPullRequests } from "../../services/chat-open-pull-requests";
import { ChatPullRequests } from "../../services/chat-pull-requests";
import { ChatStoreService } from "../../services/chat-store.service";
import { OpenPullRequestRecords } from "../../services/open-pull-request-records";
import { PullRequestLooks } from "../../services/pull-request-looks";
import { TeammateOpenPullRequests } from "../../services/teammate-open-pull-requests";
import { WorkPanelState } from "../../services/work-panel-state";
import { NumberedPullRequestRowComponent } from "../numbered-pull-request-row/numbered-pull-request-row.component";
import { PullRequestRowComponent } from "../pull-request-row/pull-request-row.component";
import { TeammateAvatarComponent } from "../teammate-avatar/teammate-avatar.component";

@Component({
  selector: "nol-teamrun-work-view",
  providers: [ChatStoreService.provider],
  templateUrl: "./work-view.component.html",
  styleUrl: "./work-view.component.css",
  imports: [ChoicePillsComponent, NumberedPullRequestRowComponent, PullRequestRowComponent, TeammateAvatarComponent, TooltipDirective]
})
export class WorkViewComponent {
  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private readonly store: ChatStoreService = inject(ChatStoreService);
  private readonly chatLists: ChatPullRequests = ChatPullRequests.of(this.context);
  private readonly teammateLists: TeammateOpenPullRequests = TeammateOpenPullRequests.of(this.context);
  private readonly openLists: ChatOpenPullRequests = ChatOpenPullRequests.of(this.context);
  private readonly panel: WorkPanelState = WorkPanelState.of(this.context);
  private readonly chatRead: WritableSignal<Signal<ChatPullRequestList> | null> = signal(null);
  private readonly teammateReads: WritableSignal<ReadonlyMap<string, Signal<OpenPullRequestList>>> = signal(new Map());
  private readonly changed: WritableSignal<number> = signal(0);
  private reading: number = 0;

  protected readonly resources: typeof Resources = Resources;
  protected readonly byline: AvatarSize = AvatarSize.Byline;
  protected readonly scopes: readonly SelectOption[] = [new SelectOption(WorkScope.ThisChat, Resources.workThisChatLabel),
    new SelectOption(WorkScope.AllChats, Resources.workAllChatsLabel)];
  protected readonly openMask: string = PullRequestLooks.groupOf(ReferenceState.Open, 1).mask;
  protected readonly failedMask: string = Resources.formatCssUrl(GitHubLooks.ofRun(CheckState.Failed).icon);
  protected readonly scope: Signal<WorkScope> = this.panel.scope;
  protected readonly chatId: Signal<string | null> = this.store.shownConversationId;
  protected readonly isAllChats: Signal<boolean> = computed(() => this.scope() === WorkScope.AllChats);
  protected readonly isSignedOut: Signal<boolean> = computed(() => this.teammateLists.accessState() === TeammateSourceState.SignedOut);
  private readonly hasAccess: Signal<boolean> = computed(() => this.teammateLists.accessState() === TeammateSourceState.Shown);
  private readonly chatList: Signal<ChatPullRequestList> = computed(() => this.chatRead()?.() ?? ChatPullRequestList.reading);
  private readonly teammateIds: Signal<readonly string[]> = computed(() => this.isAllChats() ? this.store.teammates().map(t => t.id)
    : this.store.membersOf(this.chatId()).map(t => t.teammateId), { equal: (a, b) => a.length === b.length && a.every((t, i) => t === b[i]) });
  protected readonly groups: Signal<readonly WorkGroup[]> = computed(() => {
    if (!this.hasAccess())
      return [];
    const groups = this.isAllChats() ? this.allGroups() : this.chatGroups();
    const named = NameOrder.sort(groups.filter(t => t.total > 0 || t.unread.length > 0), t => t.name);
    return [...named.filter(t => t.failing > 0), ...named.filter(t => t.failing === 0)];
  });
  protected readonly isHeadless: Signal<boolean> = computed(() => !this.isAllChats() && this.groups().length === 1
    && !Object.isNull(this.groups()[0]!.teammate));
  protected readonly failures: Signal<readonly SourceFailure[]> = computed(() => {
    const access = this.isSignedOut() ? null : this.teammateLists.accessFailure();
    if (!this.hasAccess())
      return Object.isNull(access) ? [] : [access];
    return (this.isAllChats() ? [this.openLists.failure()] : this.chatFailures()).filter(t => !Object.isNull(t));
  });
  protected readonly note: Signal<string | null> = computed(() => {
    if (!this.isAllChats() && Object.isNull(this.chatId()))
      return Resources.noChatOpenText;
    return this.hasAccess() && this.isRead() && this.groups().length === 0 && this.failures().length === 0 ? Resources.workNothingOpenText : null;
  });
  private readonly allLines: WritableSignal<readonly RepositoryLines[]> = signal([]);
  protected readonly lines: Signal<readonly RepositoryLines[]> = computed(() => this.allLines().filter(t => t.totals?.files !== 0));

  public constructor() {
    effect(onCleanup => {
      const chatId = this.chatId();
      if (Object.isNull(chatId))
        return;
      untracked(() => this.chatRead.set(this.chatLists.follow(chatId)));
      onCleanup(() => {
        this.chatLists.unfollow(chatId);
        this.chatRead.set(null);
      });
    });
    effect(() => {
      const chatId = this.chatId();
      if (!Object.isNull(chatId))
        this.chatLists.checkFolders(chatId);
    });
    effect(() => {
      const teammateIds = this.teammateIds();
      untracked(() => this.followTeammates(teammateIds));
    });
    inject(DestroyRef).onDestroy(() => this.followTeammates([]));
    effect(onCleanup => {
      if (!this.isAllChats())
        return;
      untracked(() => this.openLists.follow());
      onCleanup(() => this.openLists.unfollow());
    });
    effect(() => {
      const groups = this.groups();
      untracked(() => this.panel.noteFailing(groups));
    });
    effect(() => {
      const repositories = this.chatList().repositories;
      this.changed();
      untracked(() => void this.readLinesAsync(repositories));
    });
    inject(DestroyRef).onDestroy(this.context.onEvent(GitNames.changedEvent, t => this.onGitChanged(GitChanged.fromJson(t).folder)));
  }

  protected chooseScope(scope: string): void {
    this.panel.choose(scope === WorkScope.AllChats ? WorkScope.AllChats : WorkScope.ThisChat);
  }

  protected isOpen(group: WorkGroup): boolean {
    return this.panel.isOpen(group);
  }

  protected toggle(group: WorkGroup): void {
    this.panel.toggle(group);
  }

  protected labelOf(group: WorkGroup): string {
    return this.isOpen(group) ? group.name : Resources.formatTeammateCounts(group.name, group.total, group.failing, 0, group.unread.length > 0);
  }

  protected totalsOf(lines: RepositoryLines): string | null {
    const totals = lines.totals;
    return Object.isNull(totals) ? null : Resources.formatUncommittedTotals(totals.files, totals.added, totals.removed);
  }

  protected nameOf(folder: string): string {
    return folder.slice(Math.max(folder.lastIndexOf("/"), folder.lastIndexOf("\\")) + 1);
  }

  protected signIn(): void {
    void this.store.openSettings(Resources.gitAccountsSettingsPage);
  }

  protected readLinesAgain(): void {
    this.changed.update(t => t + 1);
  }

  private chatGroups(): readonly WorkGroup[] {
    const chatId = this.chatId();
    if (Object.isNull(chatId))
      return [];
    const open = this.chatList().items.filter(t => t.isOpen).sort((a, b) => OpenPullRequestRecords.compare(a, b));
    const teammateIds = this.teammateIds();
    const groups = teammateIds.map(id => this.teammateGroup(id, open.filter(t => this.teammateLists.hasRecorded(id, t.item.url) === true), [], []));
    const rest = open.filter(t => teammateIds.every(id => this.teammateLists.hasRecorded(id, t.item.url) === false));
    return [...groups, new WorkGroup(this.keyOf(chatId), this.titleOf(chatId), null, rest, [], [])];
  }

  private allGroups(): readonly WorkGroup[] {
    const groups = [...this.teammateReads()].map(([id, read]) => {
      const { items, numbered, unread } = read();
      return this.teammateGroup(id, items, numbered, unread);
    });
    const lists = this.openLists.listsWithout(url => this.teammateIds().some(t => this.teammateLists.hasRecorded(t, url) !== false));
    return [...groups, ...[...lists].map(([chatId, list]) => new WorkGroup(this.keyOf(chatId), this.titleOf(chatId), null, list.items, list.numbered,
      list.unread))];
  }

  private teammateGroup(teammateId: string, items: readonly ChatPullRequest[], numbered: readonly NumberedPullRequest[],
    unread: readonly SourceFailure[]): WorkGroup {
    const teammate = this.store.teammate(teammateId);
    return new WorkGroup(this.keyOf(teammateId), teammate?.name ?? Resources.defaultTeammateLabel, teammate, items, numbered, unread);
  }

  private keyOf(id: string): string {
    return Resources.formatWorkGroupKey(this.scope(), id);
  }

  private titleOf(chatId: string): string {
    return this.store.conversation(chatId)?.title ?? Resources.untitledConversation;
  }

  private chatFailures(): readonly (SourceFailure | null)[] {
    const chatId = this.chatId();
    const { failure } = this.chatList();
    return [Object.isNull(chatId) || Object.isNull(failure) ? null : new SourceFailure(failure, () => this.chatLists.readAgain(chatId)),
      ...this.teammateIds().map(t => this.teammateLists.failureOf(t))];
  }

  private isRead(): boolean {
    const areTeammatesRead = [...this.teammateReads().values()].every(t => t().state === TeammateSourceState.Shown);
    return areTeammatesRead && (this.isAllChats() ? this.openLists.isRead() : this.chatList().state === TeammateSourceState.Shown);
  }

  private followTeammates(teammateIds: readonly string[]): void {
    const previous = this.teammateReads();
    const reads = new Map<string, Signal<OpenPullRequestList>>();
    for (const teammateId of teammateIds)
      reads.set(teammateId, this.teammateLists.follow(teammateId));
    this.teammateReads.set(reads);
    for (const teammateId of previous.keys())
      this.teammateLists.unfollow(teammateId);
  }

  private onGitChanged(folder: string): void {
    if (this.chatList().repositories.includes(folder))
      this.changed.update(t => t + 1);
  }

  private async readLinesAsync(repositories: readonly string[]): Promise<void> {
    const reading = ++this.reading;
    const lines = await Promise.all(repositories.map(t => this.readTotalsAsync(t)));
    if (reading === this.reading)
      this.allLines.set(lines);
  }

  private async readTotalsAsync(folder: string): Promise<RepositoryLines> {
    try {
      const params = new GitDiffParams(folder, new DiffScope(DiffScopeKind.Worktree));
      return new RepositoryLines(folder, DiffTotals.fromJson(await this.context.requestAsync(GitNames.diffTotalsMethod, params.toJson())));
    }
    catch (error) {
      if (!(error instanceof RuntimeRequestException || error instanceof JsonException || error instanceof ProtocolException))
        throw error;
      this.context.log(Resources.formatChatLinesUnread(folder, error.message));
      return new RepositoryLines(folder, null);
    }
  }
}
