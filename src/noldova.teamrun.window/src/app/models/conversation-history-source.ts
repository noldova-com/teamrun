/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type Signal, signal, type WritableSignal } from "@angular/core";

import "@noldova/context.core";
import type { Message, MessagePage } from "@noldova/teamrun.protocol";
import { VirtualListSource } from "@noldova/ui.components.angular";

import { Resources } from "../../resources";
import { HistoryReadException } from "../exceptions/history-read.exception";

export class ConversationHistorySource extends VirtualListSource<Message> {
  private readonly rows: Map<number, Message> = new Map();
  private readonly reader: (start: number, end: number, abort: AbortSignal, isWhole: boolean) => Promise<readonly Message[]>;
  private readonly revisionSignal: WritableSignal<number> = signal(0);
  private earlierRead: Promise<void> | null = null;

  public readonly revision: Signal<number> = this.revisionSignal.asReadonly();

  public constructor(page: MessagePage, reader: (start: number, end: number, abort: AbortSignal, isWhole: boolean) => Promise<readonly Message[]>) {
    super(page.count, Resources.historyEstimate);
    this.reader = reader;
    this.hold(page);
  }

  public get held(): readonly Message[] {
    return [...this.rows.values()].toSorted((a, b) => a.sequence - b.sequence);
  }

  public find(messageId: string): Message | null {
    for (const message of this.rows.values())
      if (message.id === messageId)
        return message;
    return null;
  }

  public heldAt(sequence: number): Message | null {
    return this.rows.get(sequence) ?? null;
  }

  public holdsNewest(): boolean {
    return !Object.isNull(this.slice(Math.max(0, this.length() - Resources.messagePageSize), this.length()));
  }

  public override async readAsync(start: number, end: number, abort: AbortSignal = new AbortController().signal): Promise<readonly Message[]> {
    const messages = this.slice(start, end) ?? await this.readAndHoldAsync(start, end, abort);
    this.forget(start, end);
    return messages;
  }

  public async readEarlierAsync(start: number, before: number): Promise<void> {
    while (!Object.isNull(this.earlierRead) && Object.isNull(this.heldAt(before - 1)))
      await this.earlierRead.catch(() => undefined);
    if (!Object.isNull(this.heldAt(before - 1)))
      return;

    this.earlierRead = this.readPageBeforeAsync(this.firstMissing(start, before), before);
    try {
      await this.earlierRead;
    }
    finally {
      this.earlierRead = null;
    }
  }

  public override keyOf(item: Message): string {
    return item.id;
  }

  public upsert(message: Message): void {
    const count = this.length();
    this.rows.set(message.sequence, message);
    this.revisionSignal.update(t => t + 1);
    if (message.sequence >= count)
      this.reportInserted(count, message.sequence - count + 1);
    else
      this.reportUpdated(message.sequence, 1);
  }

  public refresh(page: MessagePage): void {
    const count = this.length();
    this.removeFrom(page.count);
    this.rows.clear();
    this.hold(page);
    this.revisionSignal.update(t => t + 1);
    if (page.count > count)
      this.reportInserted(count, page.count - count);
    const kept = Math.min(count, page.count);
    if (kept > 0)
      this.reportUpdated(0, kept);
  }

  public removeFrom(sequence: number): readonly string[] {
    const count = this.length();
    if (sequence >= count)
      return [];
    const removed: string[] = [];
    for (const [held, message] of [...this.rows])
      if (held >= sequence) {
        removed.push(message.id);
        this.rows.delete(held);
      }
    this.revisionSignal.update(t => t + 1);
    this.reportRemoved(sequence, count - sequence);
    return removed;
  }

  private hold(page: MessagePage): void {
    for (const message of page.messages)
      this.rows.set(message.sequence, message);
  }

  private firstMissing(start: number, before: number): number {
    let first = before - 1;
    while (first > start && Object.isNull(this.heldAt(first - 1)))
      first--;
    return first;
  }

  private slice(start: number, end: number): readonly Message[] | null {
    const messages: Message[] = [];
    for (let sequence = start; sequence < end; sequence++) {
      const message = this.rows.get(sequence);
      if (Object.isUndefined(message))
        return null;
      messages.push(message);
    }
    return messages;
  }

  private async readAndHoldAsync(start: number, end: number, abort: AbortSignal): Promise<readonly Message[]> {
    return this.holdRead(await this.reader(start, end, abort, true), start, end);
  }

  private async readPageBeforeAsync(start: number, before: number): Promise<void> {
    const messages = await this.reader(start, before, new AbortController().signal, false);
    const first = Math.min(before - 1, Math.max(start, before - messages.length));
    this.holdRead(messages, first, before);
    this.forget(first, before);
  }

  private holdRead(messages: readonly Message[], start: number, end: number): readonly Message[] {
    if (messages.length !== end - start || messages.some((t, index) => t.sequence !== start + index))
      throw new HistoryReadException(start, end);
    const heldBefore = this.rows.size;
    const read = messages.map(t => {
      const held = this.rows.get(t.sequence);
      if (!Object.isUndefined(held))
        return held;
      if (t.sequence < this.length())
        this.rows.set(t.sequence, t);
      return t;
    });
    if (this.rows.size > heldBefore)
      this.revisionSignal.update(t => t + 1);
    return read;
  }

  private forget(start: number, end: number): void {
    if (this.rows.size <= Resources.historyHeldRows)
      return;
    const newest = this.length() - Resources.messagePageSize;
    for (const sequence of [...this.rows.keys()])
      if (sequence < newest && (sequence < start - Resources.historyHeldRows || sequence >= end + Resources.historyHeldRows))
        this.rows.delete(sequence);
  }
}
