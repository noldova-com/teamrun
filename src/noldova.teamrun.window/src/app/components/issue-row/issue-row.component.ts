/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, computed, ElementRef, inject, input, type InputSignal, type Signal, signal, viewChild, type WritableSignal } from "@angular/core";

import "@noldova/context.core";
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import type { HostItem } from "@noldova/git.hosting.protocol";
import { IconButtonComponent, MenuComponent, MenuItemComponent, MenuTriggerDirective, TooltipDirective } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import { IssueAddress } from "../../models/issue-address";
import type { PullRequestIconGroup } from "../../models/pull-request-icon-group";
import { PullRequestLooks } from "../../services/pull-request-looks";
import { TeammateOpenIssues } from "../../services/teammate-open-issues";
import { TitleCut } from "../title-cut";

@Component({
  selector: "nol-teamrun-issue-row",
  templateUrl: "./issue-row.component.html",
  styleUrl: "./issue-row.component.css",
  imports: [IconButtonComponent, MenuComponent, MenuItemComponent, MenuTriggerDirective, TooltipDirective]
})
export class IssueRowComponent {
  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private readonly host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly titleText: Signal<ElementRef<HTMLElement>> = viewChild.required<ElementRef<HTMLElement>>("titleText");

  public readonly item: InputSignal<HostItem> = input.required<HostItem>();
  public readonly teammateId: InputSignal<string | null> = input<string | null>(null);
  public readonly teammateName: InputSignal<string> = input<string>(String.empty);

  protected readonly resources: typeof Resources = Resources;
  protected readonly failure: WritableSignal<string | null> = signal(null);
  protected readonly menuLabel: Signal<string> = computed(() => Resources.formatNamedFailure(Resources.rowMenuLabel, this.item().title));
  protected readonly look: PullRequestIconGroup = PullRequestLooks.openIssue();
  protected readonly isTitleCut: Signal<boolean> = new TitleCut(this.titleText, this.item).isCut;
  protected readonly number: Signal<string> = computed(() => Resources.formatTeammatePullRequestNumber(this.item().reference.number));

  protected openPage(): void {
    void this.context.openLinkAsync(this.item().url);
  }

  protected remove(teammateId: string): void {
    void this.removeAsync(teammateId);
  }

  private async removeAsync(teammateId: string): Promise<void> {
    const add = this.host.closest(Resources.issueOwnerSelector)?.querySelector<HTMLElement>(Resources.addIssueSelector);
    this.failure.set(null);
    try {
      await TeammateOpenIssues.of(this.context).takeAsync(IssueAddress.ofItem(this.item()), teammateId);
      add?.focus();
    }
    catch (error) {
      if (!TeammateOpenIssues.isExpected(error))
        throw error;
      if (TeammateOpenIssues.isConflict(error))
        add?.focus();
      this.failure.set(error.message);
    }
  }
}
