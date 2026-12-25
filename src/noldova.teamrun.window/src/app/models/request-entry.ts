/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { Approval, Message } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { WorkEntryKind } from "../enums/work-entry-kind";
import type { ChatStoreService } from "../services/chat-store.service";
import { AnswerLineRow } from "./answer-line-row";
import { RequestSource } from "./request-source";
import type { WaitingNote } from "./waiting-note";
import { WorkEntry } from "./work-entry";

export class RequestEntry extends WorkEntry {
  public readonly row: AnswerLineRow;
  public readonly source: RequestSource;
  public readonly chatId: string;

  public constructor(message: Message, note: WaitingNote, approval: Approval, store: ChatStoreService) {
    const source = new RequestSource(note, store);
    const row = new AnswerLineRow(approval, store.folderOf(note.chatId), t => store.terminalNameOf(note.chatId, t));
    super(`${message.id}:request:${approval.id}`, WorkEntryKind.Request, message, approval.createdAt, source.name, row.words);
    this.row = row;
    this.source = source;
    this.chatId = note.chatId;
  }

  public get said(): string {
    const { answered } = this.row;
    const place = this.source.isNamesOwnChat ? [] : [this.source.chat?.title ?? Resources.waitingChatGone];
    return [Resources.formatReplyFrom(this.source.name), ...place, ...[answered].filter(t => !Object.isNull(t)).map(t => t.said(null))].join(Resources.titleSeparator);
  }

  public static tallyOf(entries: readonly RequestEntry[]): string {
    const counts = new Map<string, number>();
    for (const { tally } of entries.map(t => t.row.answered).filter(t => !Object.isNull(t)))
      counts.set(tally, (counts.get(tally) ?? 0) + 1);
    return Resources.formatRequestTally(counts);
  }
}
