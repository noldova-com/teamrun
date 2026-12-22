/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Message, MessageStatus, type Provenance, type Provider } from "@noldova/teamrun.protocol";
import { ActiveRun } from "./active-run.js";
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
  private depth: number;
  private count: number;
  private chosen: Provider | null;
  private current: Message;
  private order: number;

  public readonly instructions: string | null;
  public readonly trigger: Message;
  public readonly run: ActiveRun;
  public readonly wake: WakeTurn | null;
  public readonly chain: string;
  public readonly continued: Message | null;

  public constructor(message: Message, provider: Provider | null, instructions: string | null, trigger: Message, hop: number,
    wake: WakeTurn | null = null, chain: string | null = null, continued: Message | null = null, turns: number = hop + 1) {
    this.current = message;
    this.chosen = provider;
    this.instructions = instructions;
    this.trigger = trigger;
    this.depth = hop;
    this.count = turns;
    this.order = message.sequence;
    this.wake = wake;
    this.chain = chain ?? message.id;
    this.continued = continued;
    this.run = new ActiveRun(message.id);
  }

  public withAwaited(): ReplyWork {
    return new ReplyWork(this.message.withAwaited(), this.provider, this.instructions, this.trigger, this.hop, this.wake, this.chain, this.continued,
      this.turns);
  }

  public get message(): Message {
    return this.current;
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
  }

  public sendFrom(origin: ReplyWork): void {
    this.sending.push(...origin.sentBy, ...origin.standsFor, ...origin.handOffs, origin.message);
  }

  public join(handOff: Message, hop: number, turns: number = hop + 1): void {
    this.joined.push(handOff);
    this.depth = Math.max(this.depth, hop);
    this.count = Math.max(this.count, turns);
  }

  public takeIn(urgent: ReplyWork): void {
    this.taken.push(urgent.trigger);
    this.sending.push(...urgent.sentBy);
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

  public start(): void {
    this.started = true;
  }

  public beginTurn(startedAt: string): void {
    this.current = this.current.withStart(startedAt);
  }

  public again(): ReplyWork {
    const { id, chatId, sequence, author, inReplyTo, details, provenance, createdAt, attachments, teammateId, teammateName, mentions, sender, isAwaited,
      isChatStarted } = this.message;
    const pending = new Message(id, chatId, sequence, author, inReplyTo, MessageStatus.Pending, details, provenance, createdAt, null, null, attachments,
      teammateId, teammateName, mentions, sender, false, null, isAwaited, isChatStarted);
    const work = new ReplyWork(pending, this.provider, this.instructions, this.trigger, this.hop, null, null, null, this.turns);
    work.joined.push(...this.joined);
    work.stood.push(...this.stood);
    work.sending.push(...this.sending);
    work.taken.push(...this.taken);
    work.order = this.order;
    return work;
  }

  public end(): void {
    this.finished = true;
    this.ending.resolve();
  }
}
