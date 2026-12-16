/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, computed, inject, input, type InputSignal, type Signal } from "@angular/core";

import "@noldova/context.core";
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import { GitHubLooks } from "@noldova/git.github.window";
import { CheckState, ReferenceState } from "@noldova/git.hosting.protocol";
import { TooltipDirective } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import type { ChatPullRequest } from "../../models/chat-pull-request";
import type { PullRequestIconGroup } from "../../models/pull-request-icon-group";
import { PullRequestLooks } from "../../services/pull-request-looks";

@Component({
  selector: "nol-teamrun-pull-request-row",
  templateUrl: "./pull-request-row.component.html",
  styleUrl: "./pull-request-row.component.css",
  imports: [TooltipDirective]
})
export class PullRequestRowComponent {
  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);

  public readonly item: InputSignal<ChatPullRequest> = input.required<ChatPullRequest>();
  public readonly hasLines: InputSignal<boolean> = input<boolean>(false);

  protected readonly resources: typeof Resources = Resources;
  protected readonly failedMask: string = Resources.formatCssUrl(GitHubLooks.ofRun(CheckState.Failed).icon);
  protected readonly look: Signal<PullRequestIconGroup> = computed(() => PullRequestLooks.groupOf(this.item().item.state, 1));
  protected readonly hasPassed: Signal<boolean> = computed(() => {
    const state = this.item().checksState;
    return state === CheckState.Succeeded || state === CheckState.Neutral;
  });
  protected readonly review: Signal<string> = computed(() => {
    const item = this.item();
    return item.item.state === ReferenceState.Draft ? Resources.teammateDraftPullRequest : Resources.teammateReviewLabels[item.reviewDecision];
  });
  protected readonly lines: Signal<string | null> = computed(() => {
    const changes = this.item().item.changes;
    return !this.hasLines() || Object.isNull(changes) || !changes.isCounted ? null : Resources.formatLineTotals(changes.additions, changes.deletions);
  });

  protected openPage(url: string): void {
    void this.context.openLinkAsync(url);
  }
}
