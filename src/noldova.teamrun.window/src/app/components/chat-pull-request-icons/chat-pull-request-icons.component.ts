/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, computed, effect, inject, input, type InputSignal, type Signal, signal, untracked, type WritableSignal } from "@angular/core";

import "@noldova/context.core";
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import { OverlaySide, PopoverDirective, PopoverOpening, PopoverTriggerDirective } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import type { ChatPullRequest } from "../../models/chat-pull-request";
import type { ChatPullRequestList } from "../../models/chat-pull-request-list";
import type { PullRequestIconGroup } from "../../models/pull-request-icon-group";
import { ChatPullRequests } from "../../services/chat-pull-requests";
import { PullRequestLooks } from "../../services/pull-request-looks";
import { PullRequestCardComponent } from "../pull-request-card/pull-request-card.component";

@Component({
  selector: "nol-teamrun-chat-pull-request-icons",
  templateUrl: "./chat-pull-request-icons.component.html",
  styleUrls: ["./chat-pull-request-icons.component.css"],
  imports: [PopoverDirective, PopoverTriggerDirective, PullRequestCardComponent]
})
export class ChatPullRequestIconsComponent {
  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private readonly lists: ChatPullRequests = ChatPullRequests.of(this.context);
  private readonly reads: WritableSignal<readonly Signal<ChatPullRequestList>[]> = signal([]);

  public readonly chatIds: InputSignal<readonly string[]> = input.required<readonly string[]>();

  private readonly shownIds: Signal<readonly string[]> = computed(() => this.chatIds(), { equal: ChatPullRequestIconsComponent.isSame });

  protected readonly resources: typeof Resources = Resources;
  protected readonly hover: PopoverOpening = PopoverOpening.Hover;
  protected readonly side: OverlaySide = OverlaySide.below;
  protected readonly items: Signal<readonly ChatPullRequest[]> = computed(() => {
    const items = new Map<string, ChatPullRequest>();
    for (const read of this.reads())
      for (const item of read().items)
        if (!items.has(item.item.url))
          items.set(item.item.url, item);
    return [...items.values()].sort((a, b) => ChatPullRequests.compare(a, b));
  });
  protected readonly groups: Signal<readonly PullRequestIconGroup[]> = computed(() => PullRequestLooks.groupsOf(this.items()));
  protected readonly label: Signal<string> = computed(() => PullRequestLooks.labelOf(this.groups()));

  public constructor() {
    effect(onCleanup => {
      const chatIds = this.shownIds();
      untracked(() => this.reads.set(chatIds.map(t => this.lists.follow(t))));
      onCleanup(() => {
        for (const chatId of chatIds)
          this.lists.unfollow(chatId);
      });
    });
    effect(() => {
      for (const chatId of this.shownIds())
        this.lists.checkFolders(chatId);
    });
  }

  private static isSame(first: readonly string[], second: readonly string[]): boolean {
    return first.length === second.length && first.every((t, i) => t === second[i]);
  }
}
