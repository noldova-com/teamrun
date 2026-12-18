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

import { Resources } from "../../resources";
import { ChatDetails } from "../services/chat-details";
import { FormatterService } from "../services/formatter.service";
import { HeaderGroup } from "./header-group";
import { MessageHeaders } from "./message-headers";
import type { ReplyGroups } from "./reply-groups";
import type { SourceRows } from "./source-rows";
import type { WorkRun } from "./work-run";

export class HeaderGroups {
  private readonly found: Signal<ReadonlyMap<string, HeaderGroup>> = computed(() => {
    this.rows.source.revision();
    const runs: Message[][] = [];
    const runOf = new Map<string, Message[]>();
    const breaks = new Set<string>();
    for (const message of this.rows.source.held) {
      if (MessageHeaders.isOwnWords(message) || this.isPassed(message))
        continue;
      const before = this.earlierOf(message);
      const known = Object.isNull(before) ? undefined : runOf.get(before.id);
      const run = known ?? [];
      if (Object.isUndefined(known))
        runs.push(run);
      else if (!Object.isNull(before) && (this.followsLine(before, message) || this.rows.work.isUnderLine(message)))
        breaks.add(message.id);
      run.push(message);
      runOf.set(message.id, run);
    }
    return new Map(runs.flatMap(run => {
      const group = this.groupOf(run, breaks);
      return run.map((t): [string, HeaderGroup] => [t.id, group]);
    }));
  });

  public constructor(private readonly rows: SourceRows, private readonly groups: ReplyGroups, private readonly headers: MessageHeaders,
    private readonly formatter: FormatterService, private readonly isHidden: (message: Message) => boolean) {
  }

  public joinsRun(message: Message, readsFollowers: boolean): boolean {
    return !Object.isNull(this.runBefore(message, readsFollowers));
  }

  public spans(run: WorkRun): boolean {
    const before = this.rows.shownBefore(run.first);
    return !Object.isNull(before) && this.of(before).members.some(t => t.sequence > run.first.sequence);
  }

  public of(message: Message): HeaderGroup {
    return this.found().get(message.id) ?? this.groupOf([message]);
  }

  private groupOf(members: readonly Message[], breaks: ReadonlySet<string> = new Set()): HeaderGroup {
    const workers = new Map(members.map((t): [string, Message] => [t.id, t]));
    for (const member of members)
      if (!this.groups.continues(member))
        this.groups.workersAfter(member).forEach(t => workers.set(t.id, t));
    const first = members.reduce(earliest => earliest);
    return new HeaderGroup(members, [...workers.values()].toSorted((a, b) => a.sequence - b.sequence), this.unreadBefore(first),
      new Set(members.filter(t => breaks.has(t.id)).map(t => t.id)));
  }

  private followsLine(before: Message, message: Message): boolean {
    for (let sequence = before.sequence + 1; sequence < message.sequence; sequence++) {
      const row = this.rows.source.heldAt(sequence);
      if (!Object.isNull(row) && row.author === MessageAuthor.User && !Object.isNull(row.sender) && this.rows.isWork(row) && !this.isHidden(row))
        return true;
    }
    return false;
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
    const before = this.groups.earlierOf(message) ?? this.runBefore(message, true);
    return !Object.isNull(before) && this.isPassed(before) ? this.earlierOf(before) : before;
  }

  private isPassed(row: Message): boolean {
    return this.rows.isWork(row) || this.isHidden(row) || this.rows.isEmptyReply(row) || this.rows.isSource(row);
  }

  private runBefore(message: Message, readsFollowers: boolean): Message | null {
    const before = this.rows.shownBefore(message);
    if (Object.isNull(before))
      return null;
    const joins = !before.details.some(t => this.formatter.isHandOffNote(t)) && !HeaderGroups.endsAlone(before) && HeaderGroups.isSameRun(before, message)
      && this.headers.authorOf(before).id === this.headers.authorOf(message).id && !this.hasOwnHeader(message, readsFollowers);
    return joins ? before : null;
  }

  private hasOwnHeader(message: Message, readsFollowers: boolean): boolean {
    return !Object.isNull(this.headers.statusLabelOf(message)) || message.sender?.outside === true
      || message.author !== MessageAuthor.User && this.headers.runningWorkOf([message, ...readsFollowers ? this.groups.followersOf(message) : []]).length > 0;
  }

  private static isSameRun(before: Message, message: Message): boolean {
    const start = new Date(before.createdAt);
    const end = new Date(message.createdAt);
    return before.sender?.chatId === message.sender?.chatId && start.toDateString() === end.toDateString()
      && end.getTime() - start.getTime() < ChatDetails.groupMinutes() * Resources.minuteLength;
  }

  private static endsAlone(message: Message): boolean {
    return message.author === MessageAuthor.User && !Object.isNull(FormatterService.wakeReceivedOf(message));
  }

}
