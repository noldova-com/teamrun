/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { afterNextRender, Component, computed, DestroyRef, effect, EnvironmentInjector, inject, Injector, type Signal, signal, untracked, type WritableSignal } from "@angular/core";

import "@noldova/context.core";
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import { GitHubLooks } from "@noldova/git.github.window";
import { CheckState, ReferenceState } from "@noldova/git.hosting.protocol";
import { NameOrder } from "@noldova/teamrun.protocol";
import { AvatarSize, ChoicePillsComponent, IconButtonComponent, SelectOption, TooltipDirective } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import { TeammateSourceState } from "../../enums/teammate-source-state";
import { WorkScope } from "../../enums/work-scope";
import type { ChatPullRequest } from "../../models/chat-pull-request";
import { ChatPullRequestList } from "../../models/chat-pull-request-list";
import type { NumberedPullRequest } from "../../models/numbered-pull-request";
import { GivenIssueNote } from "../../models/given-issue-note";
import type { IssueAddress } from "../../models/issue-address";
import type { OpenIssueList } from "../../models/open-issue-list";
import { OpenPullRequestList } from "../../models/open-pull-request-list";
import type { RepositoryLines } from "../../models/repository-lines";
import { SourceFailure } from "../../models/source-failure";
import { WorkGroup } from "../../models/work-group";
import { ChatOpenPullRequests } from "../../services/chat-open-pull-requests";
import { ChatPullRequests } from "../../services/chat-pull-requests";
import { ChatStoreService } from "../../services/chat-store.service";
import { OpenPullRequestRecords } from "../../services/open-pull-request-records";
import { PullRequestActings } from "../../services/pull-request-actings";
import { PullRequestLooks } from "../../services/pull-request-looks";
import { TeammateOpenIssues } from "../../services/teammate-open-issues";
import { TeammateOpenPullRequests } from "../../services/teammate-open-pull-requests";
import { UncommittedLines } from "../../services/uncommitted-lines";
import { WorkPanelState } from "../../services/work-panel-state";
import { IssueAddComponent } from "../issue-add/issue-add.component";
import { IssueRowComponent } from "../issue-row/issue-row.component";
import { LineTotalsComponent } from "../line-totals/line-totals.component";
import { NumberedPullRequestRowComponent } from "../numbered-pull-request-row/numbered-pull-request-row.component";
import { PullRequestRowComponent } from "../pull-request-row/pull-request-row.component";
import { TeammateAvatarComponent } from "../teammate-avatar/teammate-avatar.component";

@Component({
  selector: "nol-teamrun-work-view",
  providers: [ChatStoreService.provider],
  templateUrl: "./work-view.component.html",
  styleUrl: "./work-view.component.css",
  imports: [ChoicePillsComponent, IconButtonComponent, IssueAddComponent, IssueRowComponent, LineTotalsComponent, NumberedPullRequestRowComponent,
    PullRequestRowComponent, TeammateAvatarComponent, TooltipDirective]
})
export class WorkViewComponent {
  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private readonly isShown: Signal<boolean> = inject(WindowPartTokens.shown);
  private readonly environment: EnvironmentInjector = inject(EnvironmentInjector);
  private readonly store: ChatStoreService = inject(ChatStoreService);
  private readonly chatLists: ChatPullRequests = ChatPullRequests.of(this.context);
  private readonly teammateLists: TeammateOpenPullRequests = TeammateOpenPullRequests.of(this.context);
  private readonly issueLists: TeammateOpenIssues = TeammateOpenIssues.of(this.context);
  private readonly openLists: ChatOpenPullRequests = ChatOpenPullRequests.of(this.context);
  private readonly panel: WorkPanelState = WorkPanelState.of(this.context);
  private readonly uncommitted: UncommittedLines = new UncommittedLines(this.context);
  private readonly chatRead: WritableSignal<Signal<ChatPullRequestList> | null> = signal(null);
  private readonly teammateReads: WritableSignal<ReadonlyMap<string, Signal<OpenPullRequestList>>> = signal(new Map());
  private readonly injector: Injector = inject(Injector);
  private readonly addingKey: WritableSignal<string | null> = signal(null);
  private readonly givenNote: WritableSignal<GivenIssueNote | null> = signal(null);
  private addButton: HTMLElement | null = null;
  private followedChat: string | null = null;
  private followedOpen: string | null = null;

  protected readonly resources: typeof Resources = Resources;
  protected readonly byline: AvatarSize = AvatarSize.Byline;
  protected readonly scopes: readonly SelectOption[] = [new SelectOption(WorkScope.ThisChat, Resources.workThisChatLabel),
    new SelectOption(WorkScope.AllChats, Resources.workAllChatsLabel)];
  protected readonly openMask: string = PullRequestLooks.groupOf(ReferenceState.Open, 1).mask;
  protected readonly issueMask: string = PullRequestLooks.openIssue().mask;
  protected readonly failedMask: string = Resources.formatCssUrl(GitHubLooks.ofRun(CheckState.Failed).icon);
  protected readonly scope: Signal<WorkScope> = this.panel.scope;
  protected readonly chatId: Signal<string | null> = this.store.shownConversationId;
  protected readonly isAllChats: Signal<boolean> = computed(() => this.scope() === WorkScope.AllChats);
  protected readonly isSignedOut: Signal<boolean> = computed(() => this.teammateLists.accessState() === TeammateSourceState.SignedOut);
  private readonly hasAccess: Signal<boolean> = computed(() => this.teammateLists.accessState() === TeammateSourceState.Shown);
  private readonly chatList: Signal<ChatPullRequestList> = computed(() => this.chatRead()?.() ?? ChatPullRequestList.reading);
  private readonly repositories: Signal<readonly string[]> = computed(() => this.chatList().repositories, { equal: WorkViewComponent.isSame });
  private readonly teammateIds: Signal<readonly string[]> = computed(() => this.isAllChats() ? this.store.teammates().map(t => t.id)
    : this.store.membersOf(this.chatId()).map(t => t.teammateId), { equal: WorkViewComponent.isSame });
  private readonly areTeammatesKnown: Signal<boolean> = computed(() => this.isAllChats() ? this.store.loaded() : this.store.areMembersLoaded(this.chatId()));
  private readonly chatOpen: Signal<OpenPullRequestList> = computed(() => {
    const chatId = this.chatId();
    return Object.isNull(chatId) ? OpenPullRequestList.reading : this.openLists.listOf(chatId);
  });
  private readonly teammatesHere: Signal<ReadonlyMap<string, OpenPullRequestList>> = computed(() => {
    const branches = new Set(this.chatList().branches.map(t => t.key));
    return new Map(this.teammateIds().map(t => [t, this.teammateLists.listOn(t, branches)]));
  });
  private readonly issueRepositories: Signal<ReadonlySet<string> | null> = computed(() => this.isAllChats() ? null
    : new Set(this.chatList().homes.map(t => t.repository.toLowerCase())));
  private readonly otherChats: Signal<ReadonlyMap<string, OpenPullRequestList>> = computed(() => this.areTeammatesKnown()
    ? this.openLists.listsWithout(url => this.teammateIds().some(t => this.teammateLists.hasRecorded(t, url) !== false))
    : new Map<string, OpenPullRequestList>());
  private readonly areOpenPending: Signal<boolean> = computed(() => !this.areTeammatesKnown() || (this.isAllChats()
    ? !this.openLists.isRead() || [...this.teammateReads().values()].some(t => t().isPending) || [...this.otherChats().values()].some(t => t.isPending)
    : this.chatList().isPending || this.chatOpen().isPending || [...this.teammatesHere().values()].some(t => t.isPending)));
  private readonly isPending: Signal<boolean> = computed(() => this.areOpenPending() || this.teammateIds().some(t => this.issuesOf(t).isPending));
  protected readonly groups: Signal<readonly WorkGroup[]> = computed(() => {
    if (!this.hasAccess())
      return [];
    const groups = this.isAllChats() ? this.allGroups() : this.chatGroups();
    const named = NameOrder.sort(groups.filter(t => !t.isEmpty), t => t.name);
    return [...named.filter(t => t.failing > 0), ...named.filter(t => t.failing === 0)];
  });
  protected readonly homeless: Signal<readonly ChatPullRequest[]> = computed(() => {
    const chatId = this.chatId();
    const shown = new Set(this.groups().flatMap(t => this.rowsOf(t)).map(t => t.item.url));
    const actings = PullRequestActings.of(this.context);
    const asked = this.isAllChats() ? actings.asked() : Object.isNull(chatId) ? [] : actings.askedIn(chatId);
    return asked.filter(t => !shown.has(t.item.url));
  });
  protected readonly isHeadless: Signal<boolean> = computed(() => {
    const [only, ...others] = this.groups();
    return !this.isAllChats() && others.length === 0 && !Object.isUndefined(only) && !Object.isNull(only.teammate);
  });
  protected readonly failures: Signal<readonly SourceFailure[]> = computed(() => {
    const access = this.isSignedOut() ? null : this.teammateLists.accessFailure();
    if (!this.hasAccess())
      return Object.isNull(access) ? [] : [access];
    const created = this.createdFailure();
    return SourceFailure.unique([...Object.isNull(created) ? [] : [created], ...this.isAllChats() ? [] : this.chatFailures()]);
  });
  protected readonly note: Signal<string | null> = computed(() => {
    if (!this.isAllChats() && Object.isNull(this.chatId()))
      return Resources.noChatOpenText;
    return this.hasAccess() && !this.isPending() && this.groups().length === 0 && this.failures().length === 0 ? Resources.workNothingOpenText : null;
  });
  protected readonly lines: Signal<readonly RepositoryLines[]> = computed(() => this.uncommitted.lines().filter(t => t.totals?.files !== 0));

  public constructor() {
    const follows = [
      effect(() => {
        const chatId = this.isShown() ? this.chatId() : null;
        untracked(() => this.followChat(chatId));
        if (!Object.isNull(chatId))
          this.chatLists.checkFolders(chatId);
      }, { injector: this.environment }),
      effect(() => {
        const teammateIds = this.isShown() ? this.teammateIds() : [];
        untracked(() => this.followTeammates(teammateIds));
      }, { injector: this.environment }),
      effect(() => {
        const chatId = this.isAllChats() ? Resources.everyChatKey : this.chatId();
        const followed = this.isShown() ? chatId : null;
        untracked(() => this.followOpen(followed));
      }, { injector: this.environment }),
      effect(() => {
        const repositories = this.repositories();
        untracked(() => this.uncommitted.follow(repositories));
      }, { injector: this.environment })
    ];
    inject(DestroyRef).onDestroy(() => {
      for (const follow of follows)
        follow.destroy();
      this.followChat(null);
      this.followTeammates([]);
      this.followOpen(null);
      this.uncommitted.follow([]);
    });
    effect(() => {
      const groups = this.groups();
      untracked(() => this.panel.noteFailing(groups));
    });
    effect(() => {
      const open = new Set(this.groups().filter(t => this.canAddTo(t)).map(t => t.key));
      untracked(() => {
        if (!open.has(String(this.addingKey())))
          this.addingKey.set(null);
      });
    });
    effect(() => {
      this.chatId();
      untracked(() => this.givenNote.set(null));
    });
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

  protected rowsOf(group: WorkGroup): readonly ChatPullRequest[] {
    return [...group.items, ...group.asked];
  }

  protected canAddTo(group: WorkGroup): boolean {
    return this.isOpen(group) && !Object.isNull(group.teammate);
  }

  protected isAdding(group: WorkGroup): boolean {
    return this.addingKey() === group.key;
  }

  protected startAdding(group: WorkGroup, event: Event): void {
    this.addButton = event.currentTarget as HTMLElement;
    this.addingKey.set(group.key);
    this.givenNote.set(null);
  }

  protected noteGiven(group: WorkGroup, address: IssueAddress): void {
    this.givenNote.set(new GivenIssueNote(group.key, address));
  }

  protected givenNoteOf(group: WorkGroup): string | null {
    const note = this.givenNote();
    if (note?.groupKey !== group.key)
      return null;
    const { isPending, unreadHomes } = this.chatList();
    const isElsewhere = !isPending && unreadHomes.length === 0 && this.issueRepositories()?.has(note.repository) === false;
    return isElsewhere ? Resources.formatIssueGivenElsewhere(note.address.name) : null;
  }

  protected stopAdding(): void {
    this.addingKey.set(null);
    afterNextRender(() => this.addButton?.focus(), { injector: this.injector });
  }

  protected labelOf(group: WorkGroup): string {
    if (this.isOpen(group))
      return group.name;
    return Resources.formatTeammateCounts(group.name, group.issueCount, group.isPending ? 0 : group.total, group.isPending ? 0 : group.failing, 0,
      group.unread.length > group.issues.unread.length, group.issues.unread.length > 0);
  }

  protected retryLabelOf(group: WorkGroup, failure: SourceFailure): string {
    return Resources.formatTryAgain(Resources.formatNamedFailure(group.name, failure.text));
  }

  protected nameOf(folder: string): string {
    return folder.slice(Math.max(folder.lastIndexOf("/"), folder.lastIndexOf("\\")) + 1);
  }

  protected signIn(): void {
    void this.store.openSettings(Resources.gitAccountsSettingsPage);
  }

  protected readLinesAgain(folder: string): void {
    this.uncommitted.readAgain(folder);
  }

  private chatGroups(): readonly WorkGroup[] {
    const chatId = this.chatId();
    if (Object.isNull(chatId) || !this.areTeammatesKnown())
      return [];
    const lists = [this.chatOpen(), ...this.teammatesHere().values()];
    const items = new Map([...this.chatList().items.filter(t => t.isOpen), ...lists.flatMap(t => t.items)].reverse().map(t => [t.item.url, t]));
    const numbered = new Map(lists.flatMap(t => t.numbered).filter(t => !items.has(t.url)).map(t => [t.url, t]));
    const read = new Map([...this.chatList().items, ...lists.flatMap(t => t.asked)].map(t => [t.item.url, t]));
    const kept = [...PullRequestActings.of(this.context).askedIn(chatId), ...lists.flatMap(t => t.asked)].map(t => t.item.url);
    const asked = [...new Set(kept)].filter(t => !items.has(t)).flatMap(t => read.get(t) ?? PullRequestActings.of(this.context).askedAt(t) ?? []);
    const open = [...items.values()].sort((a, b) => OpenPullRequestRecords.compare(a, b));
    const teammateIds = this.teammateIds();
    const groups = teammateIds.map(id => this.teammateGroup(id, open.filter(t => this.teammateLists.hasRecorded(id, t.item.url) === true),
      asked.filter(t => this.teammateLists.hasRecorded(id, t.item.url) === true),
      [...numbered.values()].filter(t => this.teammateLists.hasRecorded(id, t.url) === true), [], this.areOpenPending(), this.issuesOf(id).withoutFailures()));
    return [...groups, new WorkGroup(this.keyOf(chatId), this.titleOf(chatId), null, true, open.filter(t => this.isNobodys(t.item.url)),
      asked.filter(t => this.isNobodys(t.item.url)),
      [...numbered.values()].filter(t => this.isNobodys(t.url)), [], this.areOpenPending())];
  }

  private issuesOf(teammateId: string): OpenIssueList {
    return this.issueLists.listOf(teammateId, this.issueRepositories());
  }

  private isNobodys(url: string): boolean {
    return this.teammateIds().every(t => this.teammateLists.hasRecorded(t, url) === false);
  }

  private allGroups(): readonly WorkGroup[] {
    const groups = [...this.teammateReads()].map(([id, read]) => {
      const { items, asked, numbered, unread, isPending } = read();
      const issues = this.issuesOf(id);
      return this.teammateGroup(id, items, asked, numbered, SourceFailure.unique([...unread, ...issues.unread]), isPending, issues);
    });
    const areOwnersKnown = this.teammateIds().every(t => this.teammateLists.isRecordRead(t));
    return [...groups, ...[...this.otherChats()].map(([chatId, list]) => new WorkGroup(this.keyOf(chatId), this.titleOf(chatId), null, true, list.items,
      list.asked, list.numbered, list.unread, list.isPending || !areOwnersKnown))];
  }

  private teammateGroup(teammateId: string, items: readonly ChatPullRequest[], asked: readonly ChatPullRequest[],
    numbered: readonly NumberedPullRequest[], unread: readonly SourceFailure[], isPending: boolean, issues: OpenIssueList): WorkGroup {
    return new WorkGroup(this.keyOf(teammateId), this.teammateNameOf(teammateId), this.store.teammate(teammateId), false, items, asked, numbered, unread,
      isPending, issues);
  }

  private teammateNameOf(teammateId: string): string {
    return this.store.teammate(teammateId)?.name ?? Resources.defaultTeammateLabel;
  }

  private keyOf(id: string): string {
    return Resources.formatWorkGroupKey(this.scope(), id);
  }

  private titleOf(chatId: string): string {
    return this.store.conversation(chatId)?.title ?? Resources.untitledConversation;
  }

  private createdFailure(): SourceFailure | null {
    const failure = this.openLists.failure();
    return Object.isNull(failure) ? null : new SourceFailure(failure.key, failure.text, () => {
      this.openLists.readAgain();
      this.chatLists.readCreatedAgain();
    });
  }

  private chatFailures(): readonly SourceFailure[] {
    const records = this.teammateIds().flatMap(id => {
      const failure = this.teammateLists.failureOf(id);
      return Object.isNull(failure) ? []
        : [new SourceFailure(failure.key, Resources.formatNamedFailure(this.teammateNameOf(id), failure.text), failure.retry)];
    });
    const lists = [...this.teammatesHere().values(), ...this.teammateIds().map(t => this.issuesOf(t))];
    return [...this.chatList().failures, ...records, ...this.chatOpen().unread, ...lists.flatMap(t => t.unread)];
  }

  private followChat(chatId: string | null): void {
    const previous = this.followedChat;
    if (chatId === previous)
      return;
    this.followedChat = chatId;
    this.chatRead.set(Object.isNull(chatId) ? null : this.chatLists.follow(chatId));
    if (!Object.isNull(previous))
      this.chatLists.unfollow(previous);
  }

  private followOpen(chatId: string | null): void {
    const previous = this.followedOpen;
    if (chatId === previous)
      return;
    this.followedOpen = chatId;
    if (!Object.isNull(chatId))
      this.openLists.follow(chatId);
    if (!Object.isNull(previous))
      this.openLists.unfollow(previous);
  }

  private followTeammates(teammateIds: readonly string[]): void {
    const previous = this.teammateReads();
    const reads = new Map<string, Signal<OpenPullRequestList>>();
    for (const teammateId of teammateIds) {
      reads.set(teammateId, this.teammateLists.follow(teammateId));
      this.issueLists.follow(teammateId);
    }
    this.teammateReads.set(reads);
    for (const teammateId of previous.keys()) {
      this.teammateLists.unfollow(teammateId);
      this.issueLists.unfollow(teammateId);
    }
  }

  private static isSame(first: readonly string[], second: readonly string[]): boolean {
    return first.length === second.length && first.every((t, i) => t === second[i]);
  }
}
