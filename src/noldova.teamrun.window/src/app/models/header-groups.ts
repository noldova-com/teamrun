/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type Message, MessageAuthor } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { ChatDetails } from "../services/chat-details";
import { FormatterService } from "../services/formatter.service";
import { MessageHeaders } from "./message-headers";
import type { ReplyGroups } from "./reply-groups";
import type { SourceRows } from "./source-rows";

export class HeaderGroups {
  public constructor(private readonly rows: SourceRows, private readonly groups: ReplyGroups, private readonly headers: MessageHeaders,
    private readonly formatter: FormatterService, private readonly isHidden: (message: Message) => boolean) {
  }

  public joinsRun(message: Message): boolean {
    return !Object.isNull(this.runBefore(message));
  }

  public membersOf(message: Message): readonly Message[] {
    const members = [message];
    if (MessageHeaders.isOwnWords(message) || this.rows.isEmptyReply(message))
      return members;
    this.rows.source.revision();
    for (let row = this.earlierOf(message); !Object.isNull(row); row = this.earlierOf(row))
      members.unshift(row);
    for (let row = this.laterOf(message); !Object.isNull(row); row = this.laterOf(row))
      members.push(row);
    return members;
  }

  public workersOf(members: readonly Message[]): readonly Message[] {
    return members.filter(t => !this.groups.continues(t)).flatMap(t => [t, ...this.groups.workersAfter(t)]);
  }

  private earlierOf(message: Message): Message | null {
    const before = this.groups.earlierOf(message) ?? (this.rows.placeOf(message).lineCount === 0 ? this.runBefore(message) : null);
    return !Object.isNull(before) && this.isPassed(before) ? this.earlierOf(before) : before;
  }

  private laterOf(message: Message): Message | null {
    for (let at = message.sequence + 1, row = this.rows.source.heldAt(at); !Object.isNull(row); row = this.rows.source.heldAt(++at))
      if (!this.isPassed(row))
        return this.earlierOf(row)?.id === message.id ? row : null;
    return null;
  }

  private isPassed(row: Message): boolean {
    return this.isHidden(row) || this.rows.isEmptyReply(row) || this.rows.isSource(row);
  }

  private runBefore(message: Message): Message | null {
    const { lineCount, before } = this.rows.placeOf(message);
    if (Object.isNull(before) || lineCount > 1 || lineCount === 1 && message.author === MessageAuthor.User)
      return null;
    const joins = !this.hasOwnHeader(message) && !before.details.some(t => this.formatter.isHandOffNote(t)) && !HeaderGroups.endsAlone(before)
      && HeaderGroups.isSameRun(before, message) && this.headers.authorOf(before).id === this.headers.authorOf(message).id;
    return joins ? before : null;
  }

  private hasOwnHeader(message: Message): boolean {
    return !Object.isNull(this.headers.statusLabelOf(message)) || message.sender?.outside === true
      || message.author !== MessageAuthor.User && !Object.isNull(this.headers.runningWorkOf([message, ...this.groups.followersOf(message)]));
  }

  private static endsAlone(message: Message): boolean {
    return message.author === MessageAuthor.User && !Object.isNull(FormatterService.wakeReceivedOf(message));
  }

  private static isSameRun(before: Message, message: Message): boolean {
    const start = new Date(before.createdAt);
    const end = new Date(message.createdAt);
    return before.sender?.chatId === message.sender?.chatId && start.toDateString() === end.toDateString()
      && end.getTime() - start.getTime() < ChatDetails.groupMinutes() * Resources.minuteLength;
  }
}
