/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type Message, MessageAuthor, type MessageDetail } from "@noldova/teamrun.protocol";

import { MemberSettingsNote } from "./member-settings-note";
import { SessionCompactedNote } from "./session-compacted-note";
import { SessionResetNote } from "./session-reset-note";
import type { SourceRows } from "./source-rows";
import { FormatterService } from "../services/formatter.service";

export class NoteRows {
  public constructor(private readonly rows: SourceRows, private readonly isTurnHidden: (message: Message) => boolean) {
  }

  public static noteOf(message: Message): MessageDetail | null {
    return FormatterService.usageHandOffOf(message) ?? FormatterService.teamRunNoteOf(message);
  }

  public static isLine(message: Message): boolean {
    return !Object.isNull(NoteRows.noteOf(message)) && !NoteRows.marksPlace(message);
  }

  public static marksPlace(message: Message): boolean {
    return !Object.isNull(SessionResetNote.of(message)) || !Object.isNull(MemberSettingsNote.of(message)) || !Object.isNull(SessionCompactedNote.of(message));
  }

  public replyBefore(note: Message): Message | null {
    if (!NoteRows.isLine(note) || this.rows.isWork(note))
      return null;
    let row = this.rows.source.rowAt(note.sequence - 1);
    while (!Object.isNull(row) && this.isPassed(row))
      row = this.rows.source.rowAt(row.sequence - 1);
    return Object.isNull(row) || !this.isReply(row) ? null : row;
  }

  public linesAfter(reply: Message): readonly Message[] {
    const lines: Message[] = [];
    if (!this.isReply(reply))
      return lines;
    let row = this.rows.source.rowAt(reply.sequence + 1);
    while (!Object.isNull(row) && this.isPassed(row)) {
      if (NoteRows.isLine(row) && !this.rows.isWork(row) && !this.rows.hides(row))
        lines.push(row);
      row = this.rows.source.rowAt(row.sequence + 1);
    }
    return lines;
  }

  private isPassed(row: Message): boolean {
    return !this.rows.isWork(row) && NoteRows.isLine(row) || this.isTurnHidden(row) || this.rows.hides(row);
  }

  private isReply(row: Message): boolean {
    return row.author === MessageAuthor.Provider && !this.rows.isEmptyReply(row) && Object.isNull(FormatterService.usageHandOffOf(row));
  }
}
