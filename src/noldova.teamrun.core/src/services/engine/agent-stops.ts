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
import { OpenAsk } from "./open-ask.js";

export class AgentStops implements IPreparedUpdates {
  private readonly asked: Map<string, OpenAsk> = new Map();
  private readonly open: Set<OpenAsk> = new Set();
  private readonly started: Set<string> = new Set();
  private resumed: PromiseWithResolvers<void> | null = null;
  private preparing: PromiseWithResolvers<void> | null = null;
  private stopped: boolean = false;
  private updating: boolean = false;
  private updates: number = 0;
  private stops: number = 0;
  private refused: RefusedProgram[] = [];

  public get isStopped(): boolean {
    return !Object.isNull(this.resumed);
  }

  public get current(): number | null {
    return this.isStopped ? this.stops : null;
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

  public stop(): void {
    for (const ask of [...this.open, ...[...this.asked.values()].filter(t => t.edits > 0)])
      ask.isOver = true;
    this.stopped = true;
    this.stops++;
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
    this.preparing = Promise.withResolvers<void>();
    this.updates++;
    this.refused = [];
    this.hold();
  }

  public endUpdate(): void {
    this.updating = false;
    this.preparing?.resolve();
    this.preparing = null;
    this.release();
  }

  public async untilUpdateEndsAsync(): Promise<void> {
    await this.preparing?.promise;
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
    this.grant(new OpenAsk(id, false));
  }

  public openAsk(id: string, fromOutside: boolean): OpenAsk {
    const ask = new OpenAsk(id, fromOutside || !this.isStopped);
    this.open.add(ask);
    return ask;
  }

  public grant(ask: OpenAsk): void {
    if (this.isStopped && !ask.isOver)
      this.asked.set(ask.id, ask);
  }

  public closeAsk(ask: OpenAsk): void {
    this.open.delete(ask);
  }

  public beginEdit(id: string): readonly OpenAsk[] {
    const asks = [...new Set([...this.open, ...this.asked.values()])].filter(t => t.id === id);
    for (const ask of asks)
      ask.edits++;
    return asks;
  }

  public endEdit(asks: readonly OpenAsk[], isSaved: boolean): void {
    for (const ask of asks) {
      ask.edits--;
      ask.isOver ||= isSaved;
    }
  }

  public interrupts(id: string, fromOutside: boolean): boolean {
    return fromOutside ? !this.isStopped : this.lets(id);
  }

  public lets(id: string): boolean {
    return !this.isStopped || !this.updating && this.isAsked(id);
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

  private isAsked(id: string): boolean {
    const ask = this.asked.get(id);
    return !Object.isUndefined(ask) && !ask.isOver && ask.edits === 0;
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
    this.started.clear();
  }
}
