/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IRuntimePartContext } from "@noldova/desktop.runtime";
import "@noldova/context.core";
import type { IEventListener } from "@noldova/teamrun.core";

import type { IReplyRuns } from "../interfaces/i-reply-runs.js";
import { ReplyWorkItem } from "../models/reply-work-item.js";
import { Resources } from "../resources.js";

export class ReplyWork implements IEventListener, Disposable {
  private readonly context: IRuntimePartContext;
  private readonly engine: IReplyRuns;
  private readonly items: Map<string, ReplyWorkItem> = new Map();
  private readonly unsubscribe: () => void;
  private waiting: ReadonlySet<string> = new Set();
  private isFollowing: boolean = false;

  public constructor(context: IRuntimePartContext, engine: IReplyRuns) {
    this.context = context;
    this.engine = engine;
    this.unsubscribe = engine.onLastingWorkChanged(() => this.onEvent());
  }

  public onEvent(): void {
    this.follow();
    if (this.items.size > 0 && !this.isFollowing)
      void this.followUntilIdle();
  }

  public setWaiting(messageIds: ReadonlySet<string>): void {
    this.waiting = messageIds;
    this.onEvent();
  }

  public [Symbol.dispose](): void {
    this.unsubscribe();
    for (const item of this.items.values())
      item[Symbol.dispose]();
    this.items.clear();
  }

  private follow(): void {
    const replies = this.engine.activeRunCount === 0 ? [] : this.engine.runningReplies;
    const wanted = new Map(replies.map(t => [t.messageId, Resources.formatReplyWork(t.teammate)]));
    if (wanted.size === 0 && this.engine.activeRunCount > 0)
      wanted.set(String.empty, Resources.replyWork);
    const ended: ReplyWorkItem[] = [];
    for (const [key, item] of [...this.items])
      if (!wanted.has(key)) {
        this.items.delete(key);
        ended.push(item);
      }
    for (const [key, description] of wanted) {
      const isCounted = key !== String.empty && !this.waiting.has(key);
      const item = this.items.get(key);
      if (item?.isCounted === isCounted)
        continue;
      this.items.set(key, new ReplyWorkItem(this.context.beginWork(description, isCounted ? Resources.replyKind : null), isCounted));
      if (!Object.isUndefined(item))
        ended.push(item);
    }
    for (const item of ended)
      item[Symbol.dispose]();
  }

  private async followUntilIdle(): Promise<void> {
    this.isFollowing = true;
    while (this.items.size > 0) {
      await this.engine.waitForIdle().catch(() => undefined);
      if (this.items.size > 0)
        this.follow();
    }
    this.isFollowing = false;
  }
}
