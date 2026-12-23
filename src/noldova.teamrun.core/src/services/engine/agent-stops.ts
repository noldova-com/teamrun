/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { IPreparedUpdates } from "../../interfaces/i-prepared-updates.js";
import { RefusedProgram } from "../../models/refused-program.js";
import type { ReplyWork } from "../../models/reply-work.js";

export class AgentStops implements IPreparedUpdates {
  private readonly asked: Set<string> = new Set();
  private readonly withdrawn: Set<string> = new Set();
  private readonly started: Set<string> = new Set();
  private resumed: PromiseWithResolvers<void> | null = null;
  private stopped: boolean = false;
  private updating: boolean = false;
  private updates: number = 0;
  private stops: number = 0;
  private refused: RefusedProgram[] = [];

  public get isStopped(): boolean {
    return !Object.isNull(this.resumed);
  }

  public get isStoppedByPerson(): boolean {
    return this.stopped;
  }

  public get isUpdating(): boolean {
    return this.updating;
  }

  public get lastUpdate(): number {
    return this.updating ? this.updates - 1 : this.updates;
  }

  public get lastStop(): number | null {
    return this.isStopped ? this.stops : null;
  }

  public stop(): void {
    this.stops++;
    this.stopped = true;
    this.hold();
  }

  public resume(): void {
    this.stopped = false;
    this.release();
  }

  public prepareUpdate(): void {
    if (this.updating)
      return;
    this.updating = true;
    this.updates++;
    this.refused = [];
    this.hold();
  }

  public endUpdate(): void {
    this.updating = false;
    this.release();
  }

  public noteRefused(kind: string | null, providerId: string | null): void {
    this.refused.push(new RefusedProgram(this.updates, kind, providerId));
  }

  public hasRefusedSince(update: number, kind: string, providerId: string | null): boolean {
    return this.refused.some(t => t.update > update && t.mayBeOf(kind, providerId));
  }

  public async waitAsync(): Promise<void> {
    await this.resumed?.promise;
  }

  public ask(id: string): void {
    if (this.isStopped)
      this.asked.add(id);
  }

  public askSince(id: string, stop: number | null): void {
    if (stop === this.stops)
      this.ask(id);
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
    return !this.isStopped || !this.updating && this.asked.has(id);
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
    return !item.isEnded && !item.run.isCancelled && (this.updating || !this.hasStarted(item.message.id) && !this.hasStarted(item.chain)
      && !this.hasStarted(item.trigger.id));
  }

  public holds(item: ReplyWork): boolean {
    if (this.waits(item))
      return true;
    if (!item.isEnded && !item.run.isCancelled && !this.hasStarted(item.message.id))
      this.started.add(item.message.id);
    return false;
  }

  private hold(): void {
    if (Object.isNull(this.resumed))
      this.resumed = Promise.withResolvers<void>();
  }

  private release(): void {
    this.resumed?.resolve();
    this.resumed = null;
    if (this.stopped || this.updating)
      this.hold();
    if (this.stopped)
      return;
    this.asked.clear();
    this.withdrawn.clear();
    this.started.clear();
  }
}
