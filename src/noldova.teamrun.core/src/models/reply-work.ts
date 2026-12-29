/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Message, type MessageDetail, MessageStatus, type Provenance, type Provider } from "@noldova/teamrun.protocol";
import { ActiveRun } from "./active-run.js";
import type { MovedMessages } from "./moved-messages.js";
import { ReplyProvenance } from "./reply-provenance.js";
import type { WakeTurn } from "./wake-turn.js";

export class ReplyWork {
  private readonly ending: PromiseWithResolvers<void> = Promise.withResolvers();
  private started: boolean = false;
  private finished: boolean = false;
  private readonly sent: Set<string> = new Set();
  private readonly joined: Message[] = [];
  private readonly stood: Message[] = [];
  private readonly sending: Message[] = [];
  private readonly taken: Message[] = [];
  private readonly ahead: Set<string> = new Set();
  private depth: number;
  private count: number;
  private chosen: Provider | null;
  private current: Message;
  private order: number;
  private asked: Message;
  private unknown: boolean = false;
  private placed: boolean = false;
  private turnEnded: boolean = false;
  private expected: number = 0;

  public readonly instructions: string | null;
  public readonly run: ActiveRun;
  public readonly wake: WakeTurn | null;
  public readonly chain: string;
  public readonly continued: Message | null;
  public readonly isChosenHere: boolean;

  public constructor(message: Message, provider: Provider | null, instructions: string | null, trigger: Message, hop: number,
    wake: WakeTurn | null = null, chain: string | null = null, continued: Message | null = null, turns: number = hop + 1,
    isChosenHere: boolean = false) {
    this.current = message;
    this.chosen = provider;
    this.instructions = instructions;
    this.asked = trigger;
    this.depth = hop;
    this.count = turns;
    this.order = message.sequence;
    this.wake = wake;
    this.chain = chain ?? message.id;
    this.continued = continued;
    this.isChosenHere = isChosenHere;
    this.run = new ActiveRun(message.id);
  }

  public withAwaited(): ReplyWork {
    return new ReplyWork(this.message.withAwaited(), this.provider, this.instructions, this.trigger, this.hop, this.wake, this.chain, this.continued,
      this.turns, this.isChosenHere);
  }

  public get message(): Message {
    return this.current;
  }

  public get trigger(): Message {
    return this.asked;
  }

  public get provider(): Provider | null {
    return this.chosen;
  }

  public get hop(): number {
    return this.depth;
  }

  public get turns(): number {
    return this.count;
  }

  public get place(): number {
    return this.order;
  }

  public get provenance(): Provenance {
    return ReplyProvenance.of(this.message);
  }

  public get handOffs(): readonly Message[] {
    return this.joined;
  }

  public get standsFor(): readonly Message[] {
    return this.stood;
  }

  public get sentBy(): readonly Message[] {
    return this.sending;
  }

  public get takenIn(): readonly Message[] {
    return this.taken;
  }

  public get hasUnknownSender(): boolean {
    return this.unknown;
  }

  public get continuesWork(): boolean {
    return !Object.isNull(this.continued) || !Object.isNull(this.wake) || this.taken.length > 0;
  }

  public get keepsPlace(): boolean {
    return this.placed;
  }

  public get standsAside(): boolean {
    return this.ahead.size > 0;
  }

  public get wakesAhead(): readonly string[] {
    return [...this.ahead];
  }

  public get hasTurnEnded(): boolean {
    return this.turnEnded;
  }

  public get expectsHandOff(): boolean {
    return this.expected > 0;
  }

  public get isStarted(): boolean {
    return this.started;
  }

  public get isEnded(): boolean {
    return this.finished;
  }

  public get ended(): Promise<void> {
    return this.ending.promise;
  }

  public get sentTo(): ReadonlySet<string> {
    return this.sent;
  }

  public standIn(outgoing: ReplyWork): void {
    this.stood.push(...outgoing.standsFor, ...outgoing.handOffs, outgoing.message);
    this.sending.push(...outgoing.sentBy);
    this.unknown ||= outgoing.hasUnknownSender;
  }

  public sendFrom(origin: ReplyWork): void {
    this.sending.push(...origin.sentBy, ...origin.standsFor, ...origin.handOffs, origin.message);
    this.unknown ||= origin.hasUnknownSender;
  }

  public takeSenders(handOffs: readonly Message[], standsFor: readonly Message[], sentBy: readonly Message[], hasUnknown: boolean): void {
    this.joined.push(...handOffs);
    this.stood.push(...standsFor);
    this.sending.push(...sentBy);
    this.unknown ||= hasUnknown;
  }

  public join(handOff: Message, hop: number, turns: number = hop + 1): void {
    this.joined.push(handOff);
    this.depth = Math.max(this.depth, hop);
    this.count = Math.max(this.count, turns);
  }

  public expectHandOff(): void {
    this.expected++;
  }

  public endHandOff(): void {
    this.expected--;
  }

  public takeIn(urgent: ReplyWork): void {
    this.taken.push(urgent.trigger);
    this.sending.push(...urgent.sentBy);
    this.unknown ||= urgent.hasUnknownSender;
    this.depth = Math.max(this.depth, urgent.hop);
    this.count = Math.max(this.count, urgent.turns);
  }

  public recordSend(teammateIds: readonly string[]): void {
    for (const id of teammateIds)
      this.sent.add(id);
  }

  public moveTo(provider: Provider): void {
    this.chosen = provider;
  }

  public moveToPlace(place: number): void {
    this.order = place;
  }

  public renumber(moved: MovedMessages): void {
    if (moved.chatId !== this.current.chatId)
      return;
    this.current = moved.placed(this.current);
    this.asked = moved.placed(this.asked);
    this.order = moved.placeOf(this.order);
  }

  public markTrigger(details: readonly MessageDetail[]): void {
    this.asked = this.asked.withDetails(details);
  }

  public keepPlace(): void {
    this.placed = true;
  }

  public standAside(wakeId: string): void {
    this.ahead.add(wakeId);
  }

  public standBack(wakeId: string): void {
    this.ahead.delete(wakeId);
  }

  public noteTurn(isEnded: boolean): void {
    this.turnEnded = isEnded;
  }

  public start(): void {
    this.started = true;
  }

  public beginTurn(startedAt: string): void {
    this.current = this.current.withStart(startedAt);
  }

  public waitTurn(): void {
    this.current = this.current.withoutStart();
  }

  public again(): ReplyWork {
    const { id, chatId, sequence, author, inReplyTo, details, provenance, createdAt, attachments, teammateId, teammateName, mentions, sender, isAwaited,
      isChatStarted } = this.message;
    const pending = new Message(id, chatId, sequence, author, inReplyTo, MessageStatus.Pending, details, provenance, createdAt, null, null, attachments,
      teammateId, teammateName, mentions, sender, false, null, isAwaited, isChatStarted);
    const work = new ReplyWork(pending, this.provider, this.instructions, this.trigger, this.hop, null, this.chain, null, this.turns,
      this.isChosenHere);
    work.takeSenders(this.joined, this.stood, this.sending, this.unknown);
    work.order = this.order;
    work.keepPlace();
    return work;
  }

  public end(): void {
    this.finished = true;
    this.ending.resolve();
  }
}
