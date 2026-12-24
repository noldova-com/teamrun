/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { afterNextRender, afterRenderEffect, Component, computed, DestroyRef, type ElementRef, inject, input, type InputSignal, type Signal, signal, viewChild,
  type WritableSignal } from "@angular/core";

import "@noldova/context.core";
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import { GitHubLooks } from "@noldova/git.github.window";
import { CheckState, type HostChanges, ReferenceState } from "@noldova/git.hosting.protocol";
import { TooltipDirective } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import type { ChatPullRequest } from "../../models/chat-pull-request";
import type { PullRequestIconGroup } from "../../models/pull-request-icon-group";
import { PullRequestLooks } from "../../services/pull-request-looks";
import { LineTotalsComponent } from "../line-totals/line-totals.component";

@Component({
  selector: "nol-teamrun-pull-request-row",
  templateUrl: "./pull-request-row.component.html",
  styleUrl: "./pull-request-row.component.css",
  imports: [LineTotalsComponent, TooltipDirective]
})
export class PullRequestRowComponent {
  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);

  private readonly titleText: Signal<ElementRef<HTMLElement>> = viewChild.required<ElementRef<HTMLElement>>("titleText");

  public readonly item: InputSignal<ChatPullRequest> = input.required<ChatPullRequest>();
  public readonly hasLines: InputSignal<boolean> = input<boolean>(false);

  protected readonly resources: typeof Resources = Resources;
  protected readonly failedMask: string = Resources.formatCssUrl(GitHubLooks.ofRun(CheckState.Failed).icon);
  protected readonly look: Signal<PullRequestIconGroup> = computed(() => PullRequestLooks.groupOf(this.item().item.state, 1));
  protected readonly isTitleCut: WritableSignal<boolean> = signal(false);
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
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const observer = new ResizeObserver(() => this.measureTitle());
      observer.observe(this.titleText().nativeElement);
      destroyRef.onDestroy(() => observer.disconnect());
    });
    afterRenderEffect(() => {
      this.item();
      this.measureTitle();
    });
  }

  protected openPage(url: string): void {
    void this.context.openLinkAsync(url);
  }

  private measureTitle(): void {
    const text = this.titleText().nativeElement;
    this.isTitleCut.set(text.scrollHeight > text.clientHeight);
  }
}
