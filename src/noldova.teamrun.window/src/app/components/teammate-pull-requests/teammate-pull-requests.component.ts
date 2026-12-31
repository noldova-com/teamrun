/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { afterNextRender, Component, computed, effect, ElementRef, inject, Injector, input, type InputSignal, type Signal, signal, untracked, viewChild,
  type WritableSignal } from "@angular/core";

import "@noldova/context.core";
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import { GitHubLooks } from "@noldova/git.github.window";
import { CheckState, type HostItem, ReferenceState } from "@noldova/git.hosting.protocol";
import { IconButtonComponent, OverlayAlignment, OverlaySide, PopoverDirective, PopoverOpening, PopoverTriggerDirective,
  TooltipDirective } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import { TeammateSourceState } from "../../enums/teammate-source-state";
import type { ChatPullRequest } from "../../models/chat-pull-request";
import type { NumberedPullRequest } from "../../models/numbered-pull-request";
import { OpenIssueList } from "../../models/open-issue-list";
import { OpenPullRequestList } from "../../models/open-pull-request-list";
import type { PullRequestIconGroup } from "../../models/pull-request-icon-group";
import { PullRequestSection } from "../../models/pull-request-section";
import { PullRequestLooks } from "../../services/pull-request-looks";
import { TeammateOpenIssues } from "../../services/teammate-open-issues";
import { TeammateOpenPullRequests } from "../../services/teammate-open-pull-requests";
import { IssueAddComponent } from "../issue-add/issue-add.component";
import { IssueRowComponent } from "../issue-row/issue-row.component";
import { NumberedPullRequestRowComponent } from "../numbered-pull-request-row/numbered-pull-request-row.component";
import { PullRequestRowComponent } from "../pull-request-row/pull-request-row.component";

@Component({
  selector: "nol-teamrun-teammate-pull-requests",
  templateUrl: "./teammate-pull-requests.component.html",
  styleUrl: "./teammate-pull-requests.component.css",
  imports: [IconButtonComponent, IssueAddComponent, IssueRowComponent, NumberedPullRequestRowComponent, PopoverDirective, PopoverTriggerDirective,
    PullRequestRowComponent, TooltipDirective]
})
export class TeammatePullRequestsComponent {
  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private readonly injector: Injector = inject(Injector);
  private readonly lists: TeammateOpenPullRequests = TeammateOpenPullRequests.of(this.context);
  private readonly issueLists: TeammateOpenIssues = TeammateOpenIssues.of(this.context);
  private readonly read: WritableSignal<Signal<OpenPullRequestList>> = signal(signal(OpenPullRequestList.reading));
  private readonly issueRead: WritableSignal<Signal<OpenIssueList>> = signal(signal(OpenIssueList.reading));

  private readonly trigger: Signal<PopoverTriggerDirective | undefined> = viewChild(PopoverTriggerDirective);
  private readonly counts: Signal<ElementRef<HTMLElement> | undefined> = viewChild(PopoverTriggerDirective, { read: ElementRef });
  private readonly adder: Signal<IssueAddComponent | undefined> = viewChild(IssueAddComponent);
  private readonly addButton: Signal<ElementRef<HTMLElement> | undefined> = viewChild("addButton", { read: ElementRef });
  private origin: HTMLElement | null = null;
  private isPinned: boolean = false;

  public readonly teammateId: InputSignal<string> = input.required<string>();
  public readonly name: InputSignal<string> = input.required<string>();
  public readonly chatId: InputSignal<string | null> = input<string | null>(null);
  public readonly isAligned: InputSignal<boolean> = input<boolean>(false);
  public readonly canAdd: Signal<boolean> = computed(() => this.issueLists.accessState() === TeammateSourceState.Shown);

  protected readonly resources: typeof Resources = Resources;
  protected readonly hover: PopoverOpening = PopoverOpening.Hover;
  protected readonly side: OverlaySide = OverlaySide.below;
  protected readonly alignment: OverlayAlignment = OverlayAlignment.Start;
  protected readonly openLook: PullRequestIconGroup = PullRequestLooks.groupOf(ReferenceState.Open, 1);
  protected readonly issueLook: PullRequestIconGroup = PullRequestLooks.openIssue();
  protected readonly failedMask: string = Resources.formatCssUrl(GitHubLooks.ofRun(CheckState.Failed).icon);
  protected readonly isOpen: WritableSignal<boolean> = signal(false);
  protected readonly isAdding: WritableSignal<boolean> = signal(false);
  protected readonly list: Signal<OpenPullRequestList> = computed(() => this.read()());
  protected readonly items: Signal<readonly ChatPullRequest[]> = computed(() => this.list().items);
  protected readonly failing: Signal<readonly ChatPullRequest[]> = computed(() => this.items().filter(t => t.isFailing));
  protected readonly running: Signal<number> = computed(() => this.items().filter(t => t.isChecking).length);
  protected readonly issues: Signal<OpenIssueList> = computed(() => this.issueRead()());
  protected readonly failures: Signal<readonly string[]> = computed(() => [...new Set([...this.list().failures, ...this.issues().failures])]);
  protected readonly issueCount: Signal<number> = computed(() => this.issues().isPending ? 0 : this.issues().items.length);
  protected readonly hasWork: Signal<boolean> = computed(() => this.list().total > 0 || this.list().asked.length > 0
    || this.issues().items.length > 0 || this.failures().length > 0);
  protected readonly isShown: Signal<boolean> = computed(() => this.hasWork() || this.isAdding());
  protected readonly isCounted: Signal<boolean> = computed(() => !this.list().isPending && this.list().total > 0);
  protected readonly label: Signal<string> = computed(() => {
    const isUnread = this.list().failures.length > 0;
    const areIssuesUnread = this.issues().failures.length > 0;
    if (this.list().isPending)
      return Resources.formatTeammateCounts(this.name(), this.issueCount(), 0, 0, 0, isUnread, areIssuesUnread);
    const failing = this.failing().length;
    return Resources.formatTeammateCounts(this.name(), this.issueCount(), this.list().total, failing, failing > 0 ? 0 : this.running(), isUnread,
      areIssuesUnread);
  });
  private readonly shown: Signal<readonly ChatPullRequest[]> = computed(() => this.isOpen() ? this.items()
    : this.items().slice(0, Resources.teammatePullRequestRows));
  private readonly shownNumbered: Signal<readonly NumberedPullRequest[]> = computed(() => this.isOpen() ? this.list().numbered
    : this.list().numbered.slice(0, Math.max(0, Resources.teammatePullRequestRows - this.items().length)));
  protected readonly shownIssues: Signal<readonly HostItem[]> = computed(() => this.isOpen() ? this.issues().items
    : this.issues().items.slice(0, Math.max(0, Resources.teammatePullRequestRows - this.list().total)));
  protected readonly more: Signal<string | null> = computed(() => {
    const issues = this.issues().items.length - this.shownIssues().length;
    const pullRequests = this.list().total - this.shown().length - this.shownNumbered().length;
    return issues + pullRequests === 0 ? null : Resources.formatShowMoreWork(issues, pullRequests);
  });
  protected readonly sections: Signal<readonly PullRequestSection[]> = computed(() => [
    new PullRequestSection(Resources.teammatePullRequestsFailingHeading, this.shown().filter(t => t.isFailing)),
    new PullRequestSection(Resources.chatPullRequestsHeading, [...this.shown().filter(t => !t.isFailing), ...this.list().asked], this.shownNumbered())
  ].filter(t => t.items.length + t.numbered.length > 0));

  public constructor() {
    effect(onCleanup => {
      const teammateId = this.teammateId();
      untracked(() => {
        this.read.set(this.lists.follow(teammateId));
        this.issueRead.set(this.issueLists.follow(teammateId));
      });
      onCleanup(() => {
        this.lists.unfollow(teammateId);
        this.issueLists.unfollow(teammateId);
      });
    });
    effect(() => {
      if (this.trigger()?.isOpen() === true || !this.isPinned)
        return;
      this.isPinned = false;
      untracked(() => this.isAdding.set(false));
    });
  }

  public addIssue(origin: HTMLElement): void {
    this.origin = origin;
    this.startAdding();
  }

  protected startAdding(): void {
    this.isAdding.set(true);
    afterNextRender(() => {
      if (this.trigger()?.isOpen() !== true)
        this.counts()?.nativeElement.click();
      this.isPinned = true;
      afterNextRender(() => this.adder()?.focus(), { injector: this.injector });
    }, { injector: this.injector });
  }

  protected stopAdding(): void {
    this.isAdding.set(false);
    if (this.hasWork())
      afterNextRender(() => this.addButton()?.nativeElement.focus(), { injector: this.injector });
    else
      this.origin?.focus();
  }

  protected startCard(): void {
    this.isOpen.set(false);
    this.lists.readRecent(this.teammateId());
  }

  protected showChanges(trigger: PopoverTriggerDirective): void {
    trigger.close();
    this.context.showView(Resources.chatChangesViewName);
  }

  protected showMore(event: Event): void {
    const card = (event.currentTarget as HTMLElement).closest<HTMLElement>(Resources.popoverSelector);
    card?.focus();
    this.isOpen.set(true);
    afterNextRender(() => card?.querySelectorAll<HTMLElement>(Resources.pullRequestTitleSelector)[Resources.teammatePullRequestRows]?.focus(),
      { injector: this.injector });
  }
}
