/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, computed, type ElementRef, inject, input, type InputSignal, type Signal, viewChild } from "@angular/core";

import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import type { HostItem } from "@noldova/git.hosting.protocol";
import { TooltipDirective } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import type { PullRequestIconGroup } from "../../models/pull-request-icon-group";
import { PullRequestLooks } from "../../services/pull-request-looks";
import { TitleCut } from "../title-cut";

@Component({
  selector: "nol-teamrun-issue-row",
  templateUrl: "./issue-row.component.html",
  styleUrl: "./issue-row.component.css",
  imports: [TooltipDirective]
})
export class IssueRowComponent {
  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private readonly titleText: Signal<ElementRef<HTMLElement>> = viewChild.required<ElementRef<HTMLElement>>("titleText");

  public readonly item: InputSignal<HostItem> = input.required<HostItem>();

  protected readonly look: PullRequestIconGroup = PullRequestLooks.openIssue();
  protected readonly isTitleCut: Signal<boolean> = new TitleCut(this.titleText, this.item).isCut;
  protected readonly number: Signal<string> = computed(() => Resources.formatTeammatePullRequestNumber(this.item().reference.number));

  protected openPage(): void {
    void this.context.openLinkAsync(this.item().url);
  }
}
