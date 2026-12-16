/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, inject, input, type InputSignal } from "@angular/core";

import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import { ReferenceState } from "@noldova/git.hosting.protocol";
import { TooltipDirective } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import type { NumberedPullRequest } from "../../models/numbered-pull-request";
import type { PullRequestIconGroup } from "../../models/pull-request-icon-group";
import { PullRequestLooks } from "../../services/pull-request-looks";

@Component({
  selector: "nol-teamrun-numbered-pull-request-row",
  templateUrl: "./numbered-pull-request-row.component.html",
  styleUrl: "./numbered-pull-request-row.component.css",
  imports: [TooltipDirective]
})
export class NumberedPullRequestRowComponent {
  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);

  public readonly item: InputSignal<NumberedPullRequest> = input.required<NumberedPullRequest>();

  protected readonly resources: typeof Resources = Resources;
  protected readonly look: PullRequestIconGroup = PullRequestLooks.groupOf(ReferenceState.Open, 1);

  protected openPage(): void {
    void this.context.openLinkAsync(this.item().url);
  }
}
