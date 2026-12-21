/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { ReplyWork } from "../../models/reply-work.js";

export class AgentStops {
  private readonly asked: Set<string> = new Set();
  private readonly withdrawn: Set<string> = new Set();
  private readonly started: Set<string> = new Set();
  private resumed: PromiseWithResolvers<void> | null = null;

  public get isStopped(): boolean {
    return !Object.isNull(this.resumed);
  }

  public stop(): void {
    if (Object.isNull(this.resumed))
      this.resumed = Promise.withResolvers<void>();
  }

  public resume(): void {
    this.resumed?.resolve();
    this.resumed = null;
    this.asked.clear();
    this.withdrawn.clear();
    this.started.clear();
  }

  public async waitAsync(): Promise<void> {
    while (!Object.isNull(this.resumed))
      await this.resumed.promise;
  }

  public ask(id: string): void {
    if (this.isStopped)
      this.asked.add(id);
  }

  public withdraw(id: string): void {
    this.withdrawn.delete(id);
    if (this.asked.delete(id))
      this.withdrawn.add(id);
  }

  public restore(id: string): void {
    if (this.withdrawn.delete(id))
      this.asked.add(id);
  }

  public interrupts(id: string, fromOutside: boolean): boolean {
    return fromOutside ? !this.isStopped : this.lets(id);
  }

  public lets(id: string): boolean {
    return !this.isStopped || this.asked.has(id);
  }

  public hasStarted(replyId: string): boolean {
    return !this.isStopped || this.started.has(replyId);
  }

  public start(items: readonly ReplyWork[]): void {
    if (this.isStopped)
      for (const item of items)
        this.started.add(item.message.id);
  }

  public waits(item: ReplyWork): boolean {
    return !item.isEnded && !item.run.isCancelled && !this.hasStarted(item.message.id) && !this.hasStarted(item.chain)
      && !this.hasStarted(item.trigger.id);
  }

  public holds(item: ReplyWork): boolean {
    if (this.waits(item))
      return true;
    if (!item.isEnded && !item.run.isCancelled && !this.hasStarted(item.message.id))
      this.started.add(item.message.id);
    return false;
  }
}
