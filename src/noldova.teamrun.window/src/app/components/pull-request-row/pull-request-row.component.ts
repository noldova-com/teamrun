/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { afterNextRender, Component, computed, effect, type ElementRef, inject, Injector, input, type InputSignal, type Signal, untracked,
  viewChild } from "@angular/core";

import "@noldova/context.core";
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import { GitHubLooks } from "@noldova/git.github.window";
import { CheckState, type HostChanges, ReferenceState } from "@noldova/git.hosting.protocol";
import { TooltipDirective } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import type { ChatPullRequest } from "../../models/chat-pull-request";
import type { PullRequestIconGroup } from "../../models/pull-request-icon-group";
import type { PullRequestActing } from "../../services/pull-request-acting";
import { PullRequestActings } from "../../services/pull-request-actings";
import { PullRequestLooks } from "../../services/pull-request-looks";
import { LineTotalsComponent } from "../line-totals/line-totals.component";
import { PullRequestActionsComponent } from "../pull-request-actions/pull-request-actions.component";
import { PullRequestQuestionComponent } from "../pull-request-question/pull-request-question.component";
import { TitleCut } from "../title-cut";

@Component({
  selector: "nol-teamrun-pull-request-row",
  templateUrl: "./pull-request-row.component.html",
  styleUrl: "./pull-request-row.component.css",
  imports: [LineTotalsComponent, PullRequestActionsComponent, PullRequestQuestionComponent, TooltipDirective],
  host: {
    "(pointerenter)": "acting()?.enter()",
    "(pointerleave)": "acting()?.leave()",
    "(focusin)": "acting()?.enter()",
    "(focusout)": "acting()?.leave()"
  }
})
export class PullRequestRowComponent {
  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private readonly injector: Injector = inject(Injector);

  private readonly titleText: Signal<ElementRef<HTMLElement>> = viewChild.required<ElementRef<HTMLElement>>("titleText");
  private readonly titleButton: Signal<ElementRef<HTMLElement>> = viewChild.required<ElementRef<HTMLElement>>("titleButton");
  private readonly questionBox: Signal<PullRequestQuestionComponent | undefined> = viewChild(PullRequestQuestionComponent);
  private isAsking: boolean = false;

  public readonly item: InputSignal<ChatPullRequest> = input.required<ChatPullRequest>();
  public readonly hasLines: InputSignal<boolean> = input<boolean>(false);

  protected readonly resources: typeof Resources = Resources;
  protected readonly failedMask: string = Resources.formatCssUrl(GitHubLooks.ofRun(CheckState.Failed).icon);
  protected readonly acting: Signal<PullRequestActing | null> = computed(() => this.item().isOpen
    || PullRequestActings.isAsked(this.context, this.item().item.reference) ? PullRequestActings.of(this.context).actingOf(this.item().item.reference) : null);
  protected readonly look: Signal<PullRequestIconGroup> = computed(() => PullRequestLooks.groupOf(this.item().item.state, 1));
  protected readonly isTitleCut: Signal<boolean> = new TitleCut(this.titleText, this.item).isCut;
  protected readonly hasPassed: Signal<boolean> = computed(() => this.item().checksState === CheckState.Succeeded);
  protected readonly review: Signal<string | null> = computed(() => {
    const item = this.item();
    return item.item.state === ReferenceState.Draft ? Resources.teammateDraftPullRequest : item.reviewLabel;
  });
  protected readonly lines: Signal<HostChanges | null> = computed(() => {
    const changes = this.item().item.changes;
    return !this.hasLines() || Object.isNull(changes) || !changes.isCounted || changes.additions + changes.deletions === 0 ? null : changes;
  });

  public constructor() {
    effect(() => {
      const acting = this.acting();
      const commit = this.item().item.changes?.headCommit;
      untracked(() => acting?.follow(commit));
    });
    effect(() => {
      const isAsking = !Object.isNull(this.acting()?.question() ?? null);
      if (this.isAsking && !isAsking && untracked(() => this.questionBox()?.hasFocus) === true)
        this.titleButton().nativeElement.focus();
      this.isAsking = isAsking;
    });
  }

  protected focusQuestion(): void {
    afterNextRender(() => this.questionBox()?.focus(), { injector: this.injector });
  }

  protected openPage(url: string): void {
    void this.context.openLinkAsync(url);
  }
}
