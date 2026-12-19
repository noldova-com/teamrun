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

import { FormatterService } from "../services/formatter.service";
import { MessageHeaders } from "./message-headers";
import type { ReplyGroups } from "./reply-groups";
import { ReplyPart } from "./reply-part";
import type { SourceRows } from "./source-rows";
import type { WorkRun } from "./work-run";

export class HeaderGroups {
  private readonly found: Signal<ReadonlyMap<string, ReplyPart>> = computed(() => {
    this.rows.source.revision();
    const runs: Message[][][] = [];
    const runOf = new Map<string, Message[][]>();
    for (const message of this.rows.source.held) {
      if (MessageHeaders.isOwnWords(message) || this.isPassed(message))
        continue;
      const before = this.earlierOf(message);
      const known = Object.isNull(before) ? undefined : runOf.get(before.id);
      const run = known ?? [];
      const part = run.at(-1);
      if (Object.isUndefined(known))
        runs.push(run);
      if (Object.isUndefined(part) || this.rows.work.isUnderLine(message))
        run.push([message]);
      else
        part.push(message);
      runOf.set(message.id, run);
    }
    return new Map(runs.flatMap(run => {
      const end = run.reduce((_, t) => t).reduce((_, t) => t).sequence;
      return run.flatMap((members, index) => {
        const part = this.partWith(members, index, end);
        return members.map((t): [string, ReplyPart] => [t.id, part]);
      });
    }));
  });

  public constructor(private readonly rows: SourceRows, private readonly groups: ReplyGroups, private readonly headers: MessageHeaders,
    private readonly formatter: FormatterService, private readonly isHidden: (message: Message) => boolean) {
  }

  public joins(message: Message): boolean {
    return MessageHeaders.isOwnWords(message) ? !Object.isNull(this.runBefore(message)) : !this.partOf(message).isNamedBy(message);
  }

  public spans(run: WorkRun): boolean {
    const before = this.rows.shownBefore(run.first);
    return !Object.isNull(before) && this.partOf(before).groupEnd > run.first.sequence;
  }

  public partUnder(run: WorkRun): ReplyPart | null {
    return Object.isNull(run.follower) ? null : this.partOf(run.follower);
  }

  public partOf(message: Message): ReplyPart {
    return this.found().get(message.id) ?? new ReplyPart([message], [message]);
  }

  private partWith(members: readonly Message[], index: number, groupEnd: number): ReplyPart {
    const first = members.reduce(earliest => earliest);
    const waitsForEarlier = index === 0 && first.author !== MessageAuthor.User && !this.rows.work.isUnderLine(first);
    return new ReplyPart(members, members.flatMap(t => [t, ...this.groups.quietAfter(t)]), index > 0, waitsForEarlier ? this.unreadBefore(first) : null,
      groupEnd);
  }

  private unreadBefore(first: Message): number | null {
    let start = first.sequence;
    let before = this.rows.source.heldAt(start - 1);
    while (!Object.isNull(before) && this.isPassed(before)) {
      start = before.sequence;
      before = this.rows.source.heldAt(start - 1);
    }
    return start > 0 && Object.isNull(before) ? start : null;
  }

  private earlierOf(message: Message): Message | null {
    const before = this.groups.earlierOf(message) ?? this.runBefore(message);
    return !Object.isNull(before) && this.isPassed(before) ? this.earlierOf(before) : before;
  }

  private isPassed(row: Message): boolean {
    return this.rows.isWork(row) || this.isHidden(row) || this.rows.isEmptyReply(row) || this.rows.isSource(row);
  }

  private runBefore(message: Message): Message | null {
    const before = this.rows.shownBefore(message);
    if (Object.isNull(before))
      return null;
    const joins = !before.details.some(t => this.formatter.isHandOffNote(t)) && !HeaderGroups.endsAlone(before) && !this.headers.keepsName(before, message)
      && !this.hasRunningWork(message);
    return joins ? before : null;
  }

  private hasRunningWork(message: Message): boolean {
    return message.author !== MessageAuthor.User && this.headers.runningWorkOf([message, ...this.groups.followersOf(message)]).length > 0;
  }

  private static endsAlone(message: Message): boolean {
    return message.author === MessageAuthor.User && !Object.isNull(FormatterService.wakeReceivedOf(message));
  }

}
