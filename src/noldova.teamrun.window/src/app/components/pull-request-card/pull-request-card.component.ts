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
import { GitLinkReferences } from "@noldova/git.window";
import { type LinkOpenEvent, type LinkReference, LinkReferenceCardComponent } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import type { ChatPullRequest } from "../../models/chat-pull-request";
import { LinkCard } from "../../models/link-card";

@Component({
  selector: "nol-teamrun-pull-request-card",
  templateUrl: "./pull-request-card.component.html",
  styleUrls: ["./pull-request-card.component.css"],
  imports: [LinkReferenceCardComponent]
})
export class PullRequestCardComponent {
  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private readonly read: Signal<Signal<LinkReference | null> | null> = computed(() => {
    const source = GitLinkReferences.of(null);
    const url = this.pullRequest().item.url;
    return Object.isNull(source) ? null : source.find(url, url);
  });

  public readonly pullRequest: InputSignal<ChatPullRequest> = input.required<ChatPullRequest>();

  protected readonly card: Signal<LinkCard | null> = computed(() => {
    const read = this.read();
    const reference = Object.isNull(read) ? null : read();
    return Object.isNull(reference) || Object.isNull(reference.state) ? null : new LinkCard(reference, reference.state);
  });
  protected readonly fallback: Signal<string> = computed(() => {
    const { reference, title } = this.pullRequest().item;
    return Resources.formatPullRequestLine(reference.number, title);
  });

  protected openLink(opened: LinkOpenEvent): void {
    void this.context.openLinkAsync(opened.url, { gesture: opened.gesture });
  }

  protected openItem(): void {
    void this.context.openLinkAsync(this.pullRequest().item.url);
  }
}
