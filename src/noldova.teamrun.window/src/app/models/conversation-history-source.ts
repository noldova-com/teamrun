/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type Signal, signal, untracked, type WritableSignal } from "@angular/core";

import "@noldova/context.core";
import type { Message, MessagePage, MessageShape } from "@noldova/teamrun.protocol";
import { VirtualListSource } from "@noldova/ui.components.angular";

import { Resources } from "../../resources";
import { HistoryRead } from "../enums/history-read";
import { HistoryReadException } from "../exceptions/history-read.exception";
import { EarlierPageRead } from "./earlier-page-read";
import { HeldMessages } from "./held-messages";
import { HeldShape } from "./held-shape";
import { HeldStretch } from "./held-stretch";
import { HistoryView } from "./history-view";
import { KeyedSignals } from "./keyed-signals";
import { RowShapes } from "./row-shapes";
import { ToldSignals } from "./told-signals";

export class ConversationHistorySource extends VirtualListSource<Message> {
  private readonly rows: HeldMessages = new HeldMessages();
  private readonly reader: (start: number, end: number, abort: AbortSignal, read: HistoryRead) => Promise<readonly Message[]>;
  private readonly kept: (messages: readonly Message[]) => void;
  private readonly revisionSignal: WritableSignal<number> = signal(0);
  private earlierRead: EarlierPageRead | null = null;
  private wantedStart: number = 0;
  private wantedEnd: number = 0;
  private readonly stays: AbortSignal = new AbortController().signal;
  private wantedAbort: AbortSignal = this.stays;
  private landedStart: number = 0;
  private landedEnd: number = 0;
  private asked: number = -1;
  private readonly views: Set<HistoryView> = new Set();

  public readonly revision: Signal<number> = this.revisionSignal.asReadonly();
  public readonly shapes: RowShapes = new RowShapes();
  private readonly stretchesSignal: WritableSignal<readonly HeldStretch[]> = signal([], { equal: KeyedSignals.areSame });
  private stretchesHeld: ReadonlyMap<number, HeldStretch> = new Map();
  private messagesHeld: readonly Message[] = [];
  private readonly answersHeld: Map<string, readonly number[]> = new Map();
  private readonly rowPlaces: ToldSignals<number, Message | null> = new ToldSignals((sequence: number): Message | null => this.rows.at(sequence));
  private readonly stretchPlaces: ToldSignals<number, HeldStretch | null> =
    new ToldSignals((sequence: number): HeldStretch | null => this.stretchesHeld.get(sequence) ?? null);
  private readonly sequences: ToldSignals<string, number | null> = new ToldSignals((id: string): number | null => this.find(id)?.sequence ?? null);
  private readonly answeredAt: ToldSignals<string, readonly number[]> = new ToldSignals((id: string): readonly number[] => this.answersHeld.get(id) ?? [],
    KeyedSignals.areSame);
  private readonly inside: KeyedSignals<number, boolean> = new KeyedSignals((sequence: number): boolean => sequence >= 0 && sequence < this.length(), new Map());

  public readonly stretches: Signal<readonly HeldStretch[]> = this.stretchesSignal.asReadonly();
  private laterRead: Promise<void> | null = null;

  public constructor(page: MessagePage, reader: (start: number, end: number, abort: AbortSignal, read: HistoryRead) => Promise<readonly Message[]>,
    kept: (messages: readonly Message[]) => void = () => undefined) {
    super(page.count, Resources.historyEstimate);
    this.reader = reader;
    this.kept = kept;
    this.wantedStart = Math.max(0, page.count - Resources.messagePageSize);
    this.wantedEnd = page.count;
    this.hold(page);
  }

  public get held(): readonly Message[] {
    return this.rows.all;
  }

  public find(messageId: string): Message | null {
    return this.rows.find(messageId);
  }

  public heldAt(sequence: number): Message | null {
    return this.rows.at(sequence);
  }

  public shapeAt(sequence: number): MessageShape | null {
    const held = this.heldAt(sequence);
    return Object.isNull(held) ? this.shapes.at(sequence) : HeldShape.of(held);
  }

  public timeNear(sequence: number): string | null {
    for (let near = sequence; near >= 0 && near > sequence - Resources.shapeBlockLength; near--) {
      const time = this.shapeAt(near)?.createdAt ?? null;
      if (!Object.isNull(time))
        return time;
    }
    return null;
  }

  public stretchAt(sequence: number): HeldStretch | null {
    return this.stretchPlaces.of(sequence);
  }

  public stretchOf(message: Message): HeldStretch | null {
    const row = this.rowOf(message.id);
    return Object.isNull(row) ? null : this.stretchAt(row.sequence);
  }

  public rowAt(sequence: number): Message | null {
    return this.rowPlaces.of(sequence);
  }

  public rowOf(messageId: string | null): Message | null {
    const sequence = Object.isNull(messageId) ? null : this.sequences.of(messageId);
    const row = Object.isNull(sequence) ? null : this.rowAt(sequence);
    return row?.id === messageId ? row : null;
  }

  public answersTo(messageId: string): readonly Message[] {
    return this.answeredAt.of(messageId).map(t => this.rowAt(t)).filter(t => !Object.isNull(t));
  }

  public isInside(sequence: number): boolean {
    return this.inside.of(sequence);
  }

  public keepAround(drawn: () => readonly number[], hasSelection: () => boolean = () => false): () => void {
    const view = new HistoryView(drawn, hasSelection);
    this.views.add(view);
    return () => void this.views.delete(view);
  }

  public drawnRows(): readonly number[] {
    return [...this.views].flatMap(t => t.drawn());
  }

  public hasSelection(): boolean {
    return [...this.views].some(t => t.hasSelection());
  }

  public ask(sequence: number): void {
    this.asked = sequence;
  }

  public isAskedIn(start: number, end: number): boolean {
    return this.asked >= start && this.asked < end;
  }

  public distanceOf(sequence: number): number {
    return this.wantedAbort.aborted ? ConversationHistorySource.distance(sequence, this.landedStart, this.landedEnd)
      : ConversationHistorySource.distance(sequence, this.wantedStart, this.wantedEnd);
  }

  public holdsNewest(): boolean {
    return !Object.isNull(this.slice(Math.max(0, this.length() - Resources.messagePageSize), this.length()));
  }

  public override knownAt(index: number): Message | undefined {
    const held = this.rows.at(index);
    if (Object.isNull(held))
      return undefined;
    this.reach(index - index % Resources.messagePageSize);
    return held;
  }

  public override async readAsync(start: number, end: number, abort: AbortSignal = new AbortController().signal): Promise<readonly Message[]> {
    this.wantedStart = start;
    this.wantedEnd = end;
    this.wantedAbort = abort;
    const held = this.slice(start, end);
    if (!Object.isNull(held)) {
      this.land(start, end, abort);
      return held;
    }

    const rows = new Map(this.held.filter(t => t.sequence >= start && t.sequence < end).map((t): [number, Message] => [t.sequence, t]));
    const read: Message[] = [];
    try {
      await this.readMissingAsync(start, end, rows, read, abort);
    }
    catch (error) {
      this.tellKept(read);
      throw error;
    }
    this.land(start, end, abort);
    this.tellKept(read);
    read.forEach(t => rows.set(t.sequence, t));
    return [...rows].toSorted(([a], [b]) => a - b).map(([, t]) => t);
  }

  public async readEarlierAsync(start: number, before: number, left: AbortSignal): Promise<void> {
    while (!Object.isNull(this.earlierRead) && Object.isNull(this.heldAt(before - 1))) {
      this.earlierRead.join(before, left);
      await this.earlierRead.ended;
    }
    if (left.aborted || !Object.isNull(this.heldAt(before - 1)))
      return;

    const read = new EarlierPageRead(this.firstMissing(start, before), before);
    read.join(before, left);
    this.earlierRead = read;
    try {
      await this.readPageBeforeAsync(read);
    }
    finally {
      this.earlierRead = null;
      read.end();
    }
  }

  public override keyOf(item: Message): string {
    return item.id;
  }

  public upsert(changed: Message): void {
    const count = this.length();
    const message = changed.withSequence(this.find(changed.id)?.sequence ?? changed.sequence);
    const isNew = Object.isNull(this.rows.at(message.sequence));
    this.rows.hold(message);
    this.change();
    if (message.sequence >= count)
      this.reportInserted(count, message.sequence - count + 1);
    else
      this.reportUpdated(message.sequence, 1);
    if (isNew)
      this.forget(this.landedStart, this.landedEnd);
  }

  public swap(messages: readonly Message[]): void {
    const held = messages.filter(t => this.rows.at(t.sequence)?.id === t.id);
    if (held.length === 0)
      return;
    for (const message of held)
      this.rows.hold(message);
    this.change();
    for (const message of held)
      this.reportSwapped(message.sequence, message);
  }

  public place(messages: readonly Message[]): void {
    const count = this.length();
    const start = Math.min(count, ...messages.map(t => t.sequence));
    const added = start + messages.length - count;
    this.shapes.dropFrom(start);
    const isShift = added > 0 && messages.slice(added).every((t, index) => (this.heldAt(start + index)?.id ?? t.id) === t.id);
    for (const message of messages)
      this.rows.hold(message);
    this.change();
    if (added > 0)
      this.reportInserted(isShift ? start : count, added);
    if (!isShift)
      this.reportUpdated(start, messages.length);
    this.forget(this.landedStart, this.landedEnd);
  }

  public refresh(page: MessagePage): void {
    const count = this.length();
    this.shapes.dropFrom(0);
    this.removeFrom(page.count);
    this.rows.clear();
    this.hold(page);
    this.change();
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
    this.shapes.dropFrom(sequence);
    const removed: string[] = [];
    for (const message of this.rows.all)
      if (message.sequence >= sequence) {
        removed.push(message.id);
        this.rows.drop(message.sequence);
      }
    this.change();
    this.reportRemoved(sequence, count - sequence);
    return removed;
  }

  private hold(page: MessagePage): void {
    for (const message of page.messages)
      this.rows.hold(message);
    this.cutStretches();
  }

  private change(): void {
    this.cutStretches();
    this.revisionSignal.update(t => t + 1);
  }

  private cutStretches(): void {
    const before = untracked(this.stretchesSignal);
    const held = this.rows.all;
    const stretches = HeldStretch.split(held, before);
    before.filter(t => !stretches.includes(t)).forEach(t => t.hold([]));
    const [were, are] = [new Set(this.messagesHeld), new Set(held)];
    const gone = this.messagesHeld.filter(t => !are.has(t));
    const landed = held.filter(t => !were.has(t));
    this.messagesHeld = held;
    this.keepAnswers(gone, landed);
    const had = this.stretchesHeld;
    const has = new Map(stretches.flatMap(t => t.places().map((place): [number, HeldStretch] => [place, t])));
    this.stretchesHeld = has;
    this.stretchesSignal.set(stretches);
    for (const place of new Set([...had.keys(), ...has.keys()]))
      if (had.get(place) !== has.get(place))
        this.stretchPlaces.tell(place);
    for (const { id, inReplyTo, sequence } of [...gone, ...landed]) {
      this.rowPlaces.tell(sequence);
      this.sequences.tell(id);
      if (!Object.isNull(inReplyTo))
        this.answeredAt.tell(inReplyTo);
    }
  }

  private keepAnswers(gone: readonly Message[], landed: readonly Message[]): void {
    const left = new Set(gone.map(t => t.sequence));
    const added = new Map<string | null, number[]>();
    for (const { inReplyTo, sequence } of landed) {
      const places = added.get(inReplyTo) ?? [];
      places.push(sequence);
      added.set(inReplyTo, places);
    }
    for (const asked of new Set([...gone, ...landed].flatMap(t => Object.isNull(t.inReplyTo) ? [] : [t.inReplyTo]))) {
      const places = (this.answersHeld.get(asked) ?? []).filter(t => !left.has(t)).concat(added.get(asked) ?? []);
      if (places.length > 0)
        this.answersHeld.set(asked, places.toSorted((a, b) => a - b));
      else
        this.answersHeld.delete(asked);
    }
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
      const message = this.rows.at(sequence);
      if (Object.isNull(message))
        return null;
      messages.push(message);
    }
    return messages;
  }

  private async readMissingAsync(start: number, end: number, rows: ReadonlyMap<number, Message>, read: Message[], abort: AbortSignal): Promise<void> {
    for (let first = start; first < end; first++) {
      if (rows.has(first))
        continue;
      let last = first + 1;
      while (last < end && !rows.has(last))
        last++;
      read.push(...this.holdRead(await this.reader(first, last, abort, HistoryRead.Block), first, last));
      first = last;
    }
  }

  private async readPageBeforeAsync(read: EarlierPageRead): Promise<void> {
    const { start, before } = read;
    const messages = await this.reader(start, before, read.abort, HistoryRead.Earlier);
    const first = Math.min(before - 1, Math.max(start, before - messages.length));
    this.holdRead(messages, first, before);
    this.forget(first, before);
    this.tellKept(messages);
  }

  private reach(start: number): void {
    const end = Math.min(start + Resources.messagePageSize, this.length());
    this.wantedStart = start;
    this.wantedEnd = end;
    this.wantedAbort = this.stays;
    this.landedStart = start;
    this.landedEnd = end;
  }

  private land(start: number, end: number, abort: AbortSignal): void {
    if (!abort.aborted) {
      this.landedStart = start;
      this.landedEnd = end;
    }
    this.forget(this.landedStart, this.landedEnd);
  }

  private tellKept(messages: readonly Message[]): void {
    this.kept(messages.filter(t => !Object.isNull(this.heldAt(t.sequence))));
  }

  private holdRead(messages: readonly Message[], start: number, end: number): readonly Message[] {
    if (messages.length !== end - start || messages.some((t, index) => t.sequence !== start + index))
      throw new HistoryReadException(start, end);
    const heldBefore = this.rows.size;
    const read = messages.map(t => {
      const held = this.rows.at(t.sequence);
      if (!Object.isNull(held))
        return held;
      if (t.sequence < this.length())
        this.rows.hold(t);
      return t;
    });
    if (this.rows.size > heldBefore)
      this.change();
    return read;
  }

  private forget(start: number, end: number): void {
    const before = this.rows.size;
    if (before <= Resources.historyHeldRows)
      return;
    const newest = this.length() - Resources.messagePageSize;
    const drawn = this.drawnRows();
    const selections = [...this.views].map(t => t.selected).filter(t => t.length > 0);
    for (const { sequence } of this.rows.all)
      if (sequence < newest && this.distanceOf(sequence) > Resources.historyHeldRows
        && ConversationHistorySource.distance(sequence, this.landedStart, this.landedEnd) > Resources.historyHeldRows
        && ConversationHistorySource.distance(sequence, start, end) > Resources.historyHeldRows
        && drawn.every(t => Math.abs(sequence - t) > Resources.historyHeldRows)
        && selections.every(t => ConversationHistorySource.distance(sequence, Math.min(...t), Math.max(...t) + 1) > 0))
        this.rows.drop(sequence);
    if (this.rows.size < before)
      this.cutStretches();
  }

  private static distance(sequence: number, start: number, end: number): number {
    return Math.max(0, start - sequence, sequence - end + 1);
  }

  public async readLaterAsync(after: number, end: number, left: AbortSignal): Promise<void> {
    while (!Object.isNull(this.laterRead))
      await this.laterRead.catch(() => undefined);
    const last = Math.min(end, this.length());
    if (left.aborted || after >= last || !Object.isNull(this.heldAt(after)))
      return;
    let stop = after + 1;
    while (stop < last && Object.isNull(this.heldAt(stop)))
      stop++;
    const read = this.readPageAfterAsync(after, stop, left);
    this.laterRead = read;
    try {
      await read;
    }
    finally {
      this.laterRead = null;
    }
  }

  private async readPageAfterAsync(start: number, end: number, left: AbortSignal): Promise<void> {
    const read = (await this.reader(start, end, left, HistoryRead.Later)).filter(t => t.sequence < end);
    if (read.length === 0)
      return;
    this.holdRead(read, start, start + read.length);
    this.forget(start, start + read.length);
    this.tellKept(read);
  }
}
