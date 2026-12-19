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
import { DiffScope, DiffScopeKind, DiffTotals, GitChanged, GitDiffParams, GitNames, ProtocolException } from "@noldova/git.protocol";
import { ReferenceState } from "@noldova/git.hosting.protocol";

import { Resources } from "../../../resources";
import { TeammateSourceState } from "../../enums/teammate-source-state";
import type { ChatPullRequest } from "../../models/chat-pull-request";
import { ChatPullRequestList } from "../../models/chat-pull-request-list";
import type { CiLabel } from "../../models/ci-label";
import type { PullRequestIconGroup } from "../../models/pull-request-icon-group";
import { RepositoryLines } from "../../models/repository-lines";
import { ChatPullRequests } from "../../services/chat-pull-requests";
import { ChatStoreService } from "../../services/chat-store.service";
import { PullRequestLooks } from "../../services/pull-request-looks";

@Component({
  selector: "nol-teamrun-chat-changes-view",
  providers: [ChatStoreService.provider],
  templateUrl: "./chat-changes-view.component.html",
  styleUrl: "./chat-changes-view.component.css"
})
export class ChatChangesViewComponent {
  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private readonly store: ChatStoreService = inject(ChatStoreService);
  private readonly lists: ChatPullRequests = ChatPullRequests.of(this.context);
  private readonly read: WritableSignal<Signal<ChatPullRequestList> | null> = signal(null);
  private readonly changed: WritableSignal<number> = signal(0);
  private reading: number = 0;

  protected readonly resources: typeof Resources = Resources;
  protected readonly chatId: Signal<string | null> = this.store.shownConversationId;
  protected readonly list: Signal<ChatPullRequestList> = computed(() => {
    const read = this.read();
    return Object.isNull(read) ? ChatPullRequestList.reading : read();
  });
  protected readonly note: Signal<string | null> = computed(() => {
    const { state, items, failure } = this.list();
    if (!Object.isNull(failure))
      return failure;
    if (state === TeammateSourceState.Shown)
      return items.length === 0 ? Resources.chatNoPullRequestsText : null;
    return ChatChangesViewComponent.noteOf(state);
  });
  protected readonly lines: WritableSignal<readonly RepositoryLines[]> = signal([]);

  public constructor() {
    effect(onCleanup => {
      const chatId = this.chatId();
      untracked(() => this.read.set(Object.isNull(chatId) ? null : this.lists.follow(chatId)));
      onCleanup(() => {
        if (!Object.isNull(chatId))
          this.lists.unfollow(chatId);
      });
    });
    effect(() => {
      const chatId = this.chatId();
      if (!Object.isNull(chatId))
        this.lists.checkFolders(chatId);
    });
    effect(() => {
      const repositories = this.list().repositories;
      this.changed();
      untracked(() => void this.readLinesAsync(repositories));
    });
    inject(DestroyRef).onDestroy(this.context.onEvent(GitNames.changedEvent, t => this.onGitChanged(GitChanged.fromJson(t).folder)));
  }

  protected groupOf(item: ChatPullRequest): PullRequestIconGroup {
    return PullRequestLooks.groupOf(item.item.state, 1);
  }

  protected titleOf(item: ChatPullRequest): string {
    return Resources.formatPullRequestLine(item.item.reference.number, item.item.title);
  }

  protected ciOf(item: ChatPullRequest): CiLabel | null {
    return Object.isNull(item.checksState) || item.item.state !== ReferenceState.Open ? null : Resources.teammateCiLabels[item.checksState];
  }

  protected reviewOf(item: ChatPullRequest): string {
    const state = item.item.state;
    if (state === ReferenceState.Draft)
      return Resources.teammateDraftPullRequest;
    if (state !== ReferenceState.Open)
      return Resources.pullRequestStateLabels[state];
    return Resources.teammateReviewLabels[item.reviewDecision];
  }

  protected linesOf(item: ChatPullRequest): string | null {
    const changes = item.item.changes;
    return Object.isNull(changes) || !changes.isCounted || changes.additions + changes.deletions === 0 ? null : Resources.formatLineTotals(changes.additions, changes.deletions);
  }

  protected totalsOf(lines: RepositoryLines): string {
    const totals = lines.totals;
    if (Object.isNull(totals))
      return Resources.chatLinesUnreadText;
    return totals.files === 0 ? Resources.chatNoUncommittedText : Resources.formatUncommittedTotals(totals.files, totals.added, totals.removed);
  }

  protected nameOf(folder: string): string {
    return folder.slice(Math.max(folder.lastIndexOf("/"), folder.lastIndexOf("\\")) + 1);
  }

  protected open(item: ChatPullRequest): void {
    void this.context.openLinkAsync(item.item.url);
  }

  private onGitChanged(folder: string): void {
    if (this.list().repositories.includes(folder))
      this.changed.update(t => t + 1);
  }

  private async readLinesAsync(repositories: readonly string[]): Promise<void> {
    const reading = ++this.reading;
    const lines = await Promise.all(repositories.map(t => this.readTotalsAsync(t)));
    if (reading === this.reading)
      this.lines.set(lines);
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

  private static noteOf(state: TeammateSourceState): string {
    return state === TeammateSourceState.SignedOut ? Resources.teammateGitHubSignedOut : Resources.teammateWorkReading;
  }
}
