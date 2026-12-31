/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { computed, DestroyRef, effect, EnvironmentInjector, inject, Injectable, type Signal, signal, untracked, type WritableSignal } from "@angular/core";

import "@noldova/context.core";
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";

import type { ChatPullRequest } from "../models/chat-pull-request";
import type { OpenPullRequestList } from "../models/open-pull-request-list";
import { PullRequestNeed } from "../models/pull-request-need";
import { SameList } from "../models/same-list";
import { ChatStoreService } from "./chat-store.service";
import { MergeReads } from "./merge-reads";
import { PullRequestActings } from "./pull-request-actings";
import { PullRequestTimer } from "./pull-request-timer";
import { TeammateOpenPullRequests } from "./teammate-open-pull-requests";

@Injectable()
export class TodayPullRequests {
  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private readonly store: ChatStoreService = inject(ChatStoreService);
  private readonly lists: TeammateOpenPullRequests = TeammateOpenPullRequests.of(this.context);
  private readonly followed: WritableSignal<ReadonlyMap<string, Signal<OpenPullRequestList>>> = signal(new Map());
  private readonly teammateIds: Signal<readonly string[]> = computed(() => this.store.teammates().map(t => t.id).toSorted(), { equal: SameList.of });
  private readonly reads: MergeReads = new MergeReads(this.context, new PullRequestTimer());
  private readonly isWhole: Signal<boolean> = computed(() => this.followed().size > 0 && [...this.followed().values()].every(t => !t().isPending));
  private readonly items: Signal<ReadonlyMap<string, ChatPullRequest>> = computed(() =>
    new Map([...this.followed().values()].flatMap(t => [...t().items, ...t().asked]).map(t => [t.item.url, t])));

  public readonly needs: Signal<readonly PullRequestNeed[]> = computed(() => {
    const working = new Set(this.store.workingReplies().map(t => t.teammateId));
    const owners = new Map<string, string[]>();
    for (const [teammateId, list] of this.followed())
      for (const item of [...list().items, ...list().asked])
        owners.set(item.item.url, [...owners.get(item.item.url) ?? [], teammateId]);
    const actings = PullRequestActings.of(this.context);
    return [...this.items()].map(([url, item]) => {
      const ids = owners.get(url) ?? [];
      return PullRequestNeed.of(ids[0] ?? String.empty, item, actings.actingOf(item.item.reference), ids.some(t => working.has(t)));
    }).filter(t => !Object.isNull(t));
  });

  public constructor() {
    const isShown = inject(WindowPartTokens.shown);
    const environment = inject(EnvironmentInjector);
    const read = effect(() => {
      const items = [...this.items().values()];
      const isWhole = this.isWhole();
      untracked(() => this.reads.follow(items, isWhole));
    }, { injector: environment });
    const follow = effect(onCleanup => {
      const teammateIds = isShown() ? this.teammateIds() : [];
      untracked(() => this.followed.set(new Map(teammateIds.map(t => [t, this.lists.follow(t)]))));
      onCleanup(() => {
        for (const teammateId of teammateIds)
          this.lists.unfollow(teammateId);
      });
    }, { injector: environment });
    inject(DestroyRef).onDestroy(() => {
      follow.destroy();
      read.destroy();
      this.reads.follow([], false);
    });
  }
}
