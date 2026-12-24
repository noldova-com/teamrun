/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { computed, type Signal } from "@angular/core";
import "@noldova/context.core";
import { type Message, MessageAuthor } from "@noldova/teamrun.protocol";

import { ChatDetails } from "../services/chat-details";
import { FormatterService } from "../services/formatter.service";
import type { HeldStretch } from "./held-stretch";
import { KeyedSignals } from "./keyed-signals";
import { MessageHeaders } from "./message-headers";
import { NameLines } from "./name-lines";
import type { ReplyGroups } from "./reply-groups";
import { ReplyPart } from "./reply-part";
import { ReplySection } from "./reply-section";
import type { SourceRows } from "./source-rows";
import type { WorkRun } from "./work-run";

export class HeaderGroups {
  private readonly found: KeyedSignals<HeldStretch, ReadonlyMap<string, ReplyPart>> = new KeyedSignals((stretch: HeldStretch): ReadonlyMap<string, ReplyPart> => {
    const isWhole = ChatDetails.lastTextOnly();
    const runs: Message[][][] = [];
    const joined = new Map<Message[][], ReplySection>();
    const runOf = new Map<string, Message[][]>();
    const lines = new NameLines(this.headers);
    for (const message of stretch.messages) {
      const line = this.rows.work.runOf(message);
      if (!Object.isNull(line))
        lines.pass(line);
      else if (MessageHeaders.isOwnWords(message) && !this.isHidden(message))
        lines.end();
      if (MessageHeaders.isOwnWords(message) || this.isPassed(message))
        continue;
      const before = this.earlierOf(message);
      if (Object.isNull(before)) {
        const steers = this.rows.reasons.steersOf(message);
        if (steers.some(MessageHeaders.isOwnWords)) {
          const prior = this.earlierOf(message, true);
          const previous = Object.isNull(prior) ? undefined : runOf.get(prior.id);
          const first = ReplySection.of(message, steers).at(0);
          if (!Object.isUndefined(previous) && !Object.isUndefined(first) && (isWhole || !this.rows.work.isUnderLine(message))) {
            joined.set(previous, first);
            previous.at(-1)?.push(first.reply);
            lines.join(previous, first.reply);
          }
        }
      }
      const known = Object.isNull(before) ? undefined : runOf.get(before.id);
      const run = known ?? [];
      const part = run.at(-1);
      if (Object.isUndefined(known))
        runs.push(run);
      if (Object.isUndefined(part) || !isWhole && this.rows.work.isUnderLine(message))
        run.push([message]);
      else
        part.push(message);
      runOf.set(message.id, run);
      lines.join(run, message);
    }
    lines.end();
    return new Map(runs.flatMap(run => {
      const end = run.reduce((_, t) => t).reduce((_, t) => t).sequence;
      const under = lines.of(run);
      const folding = isWhole ? under.filter(t => t.isOwn).map(t => t.run) : [];
      const start = joined.get(run);
      const counted = this.countedIn(run.flat(), under.flatMap(t => t.replies), start);
      return run.flatMap((members, index) => {
        const part = this.partWith(members, index, end, folding, index === 0 ? counted : [], start);
        return members.map((t): [string, ReplyPart] => [t.id, part]);
      });
    }));
  }, new WeakMap());

  private readonly holding: KeyedSignals<HeldStretch, ReadonlyMap<string, ReplyPart>> = new KeyedSignals((stretch: HeldStretch): ReadonlyMap<string, ReplyPart> =>
    new Map(this.partsIn(stretch).flatMap(part => part.lines.map((t): [string, ReplyPart] => [t.id, part]))), new WeakMap());

  private readonly countedIds: Signal<ReadonlySet<string>> = computed(() => new Set(this.parts().flatMap(t => t.counted).map(t => t.id)));

  public readonly parts: Signal<readonly ReplyPart[]> = computed(() => this.rows.source.stretches().flatMap(t => this.partsIn(t)));

  public constructor(private readonly rows: SourceRows, private readonly groups: ReplyGroups, private readonly headers: MessageHeaders,
    private readonly formatter: FormatterService, private readonly isHidden: (message: Message) => boolean) {
  }

  public partsIn(stretch: HeldStretch): readonly ReplyPart[] {
    return [...new Set(this.found.of(stretch).values())];
  }

  public joins(message: Message): boolean {
    return MessageHeaders.isOwnWords(message) ? !Object.isNull(this.runBefore(message)) : !this.partOf(message).isNamedBy(message);
  }

  public spans(run: WorkRun): boolean {
    const before = this.rows.shownBefore(run.first);
    return !Object.isNull(before) && this.partOf(before).groupEnd > run.first.sequence;
  }

  public isUnderReply(run: WorkRun): boolean {
    return !ChatDetails.lastTextOnly() && this.rows.shownBefore(run.first)?.author === MessageAuthor.Provider;
  }

  public othersOn(run: WorkRun, workers: readonly Message[]): readonly string[] {
    const above = this.rows.shownBefore(run.first);
    const replies = [...run.replies, ...workers].filter(t => !this.formatter.isWaitingForTurn(t));
    return above?.author !== MessageAuthor.Provider || replies.every(t => this.headers.isSameAuthor(above, t)) ? []
      : [...new Set(replies.sort((a, b) => a.sequence - b.sequence).map(t => this.headers.authorOf(t).name))];
  }

  public partUnder(run: WorkRun): ReplyPart | null {
    return Object.isNull(run.follower) || ChatDetails.lastTextOnly() ? null : this.partOf(run.follower);
  }

  public partHolding(run: WorkRun): ReplyPart | null {
    const stretch = this.rows.source.stretchOf(run.first);
    return Object.isNull(stretch) ? null : this.holding.of(stretch).get(run.id) ?? null;
  }

  public isCounted(message: Message): boolean {
    return this.countedIds().has(message.id);
  }

  public countedAt(message: Message): readonly Message[] {
    const part = this.partOf(message);
    return part.isNamedBy(message) && (!Object.isNull(this.foundOf(message)) || !this.isCounted(message)) ? part.counted : [];
  }

  public partBeforeSteer(message: Message): ReplyPart | null {
    const before = this.earlierOf(message, true);
    const part = Object.isNull(before) ? null : this.partOf(before);
    return part?.joinedStart?.reply.id === message.id ? part : null;
  }

  public partOf(message: Message): ReplyPart {
    return this.foundOf(message) ?? new ReplyPart([message], [message]);
  }

  public earlierOf(message: Message, beforeSteer: boolean = false): Message | null {
    const before = this.groups.earlierOf(message, beforeSteer) ?? this.runBefore(message, beforeSteer);
    return !Object.isNull(before) && this.isPassed(before) ? this.earlierOf(before) : before;
  }

  private foundOf(message: Message): ReplyPart | null {
    const stretch = this.rows.source.stretchOf(message);
    return Object.isNull(stretch) ? null : this.found.of(stretch).get(message.id) ?? null;
  }

  private partWith(members: readonly Message[], index: number, groupEnd: number, lines: readonly WorkRun[], counted: readonly Message[],
    start?: ReplySection): ReplyPart {
    const first = members.reduce(earliest => earliest);
    const last = members.reduce((_, member) => member);
    const isReplies = first.author !== MessageAuthor.User;
    const before = isReplies && index === 0 && !this.rows.work.isUnderLine(first) ? this.unreadBeyond(first, -1) : null;
    const quiet = lines.flatMap(t => t.replies).filter(t => !this.formatter.isActive(t));
    const replies = members.flatMap(t => t === start?.reply ? [t] : [t, ...this.groups.quietAfter(t)]);
    const workers = [...new Set([...replies, ...quiet])].sort((a, b) => a.sequence - b.sequence);
    return new ReplyPart(members, workers, index > 0, Object.isNull(before) ? null : before + 1,
      isReplies ? this.unreadBeyond(last, 1) : null, groupEnd, lines, counted, start);
  }

  private countedIn(replies: readonly Message[], onLines: readonly Message[], start?: ReplySection): readonly Message[] {
    if (replies.some(t => t.author === MessageAuthor.User))
      return [];
    const counted = new Set<Message>();
    for (const reply of replies)
      if (reply === start?.reply)
        counted.add(reply);
      else if (!counted.has(reply))
        [reply, ...this.groups.followersOf(reply)].forEach(t => counted.add(t));
    return [...new Set([...counted, ...onLines])];
  }

  private unreadBeyond(edge: Message, step: -1 | 1): number | null {
    let sequence = edge.sequence + step;
    let beyond = this.rows.source.rowAt(sequence);
    while (!Object.isNull(beyond) && this.isPassed(beyond) && (step < 0 || !this.rows.work.drawsLine(beyond))) {
      sequence += step;
      beyond = this.rows.source.rowAt(sequence);
    }
    return Object.isNull(beyond) && this.rows.source.isInside(sequence) ? sequence : null;
  }

  private isPassed(row: Message): boolean {
    return this.rows.isWork(row) || this.isHidden(row) || this.rows.isEmptyReply(row) || this.rows.isSource(row);
  }

  private runBefore(message: Message, beforeSteer: boolean = false): Message | null {
    const before = this.rows.shownBefore(message);
    if (Object.isNull(before))
      return null;
    const joins = !before.details.some(t => this.formatter.isHandOffNote(t)) && !HeaderGroups.endsAlone(before)
      && !this.headers.keepsName(before, message, beforeSteer);
    return joins ? before : null;
  }

  private static endsAlone(message: Message): boolean {
    return message.author === MessageAuthor.User && !Object.isNull(FormatterService.wakeReceivedOf(message));
  }
}
