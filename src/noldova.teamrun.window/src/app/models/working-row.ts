/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Message, Work } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import type { IIdentified } from "../interfaces/i-identified";

export class WorkingRow implements IIdentified {
  public readonly id: string;
  public readonly teammateId: string | null;
  public readonly teammateIds: readonly string[];
  public readonly text: string;
  public readonly chatId: string;
  public readonly chatCount: number;
  public readonly replyId: string;
  public readonly startedAt: string;

  public constructor(id: string, teammateId: string | null, teammateIds: readonly string[], text: string, chatId: string,
    chatCount: number, replyId: string, startedAt: string) {
    this.id = id;
    this.teammateId = teammateId;
    this.teammateIds = teammateIds;
    this.text = text;
    this.chatId = chatId;
    this.chatCount = chatCount;
    this.replyId = replyId;
    this.startedAt = startedAt;
  }

  public static ofWork(work: Work, reply: Message | null, step: string | null): WorkingRow {
    const { teammateId, chatId } = reply ?? work;
    return new WorkingRow(work.id, teammateId, work.teammateIds, step ?? Resources.formatWorkText(work.text), chatId, 1,
      reply?.id ?? work.replyId, work.startedAt);
  }

  public static ofTeammate(newest: WorkingRow, rows: readonly WorkingRow[]): WorkingRow {
    const [teammateIds, text] = rows.length === 1 ? [newest.teammateIds, newest.text] : [[], Resources.formatPiecesOfWork(rows.length)];
    return new WorkingRow(Resources.formatSeveralWorksId(newest.teammateId), newest.teammateId, teammateIds, text, newest.chatId,
      new Set(rows.map(t => t.chatId)).size, newest.replyId, newest.startedAt);
  }

  public static ofReply(reply: Message, step: string | null): WorkingRow {
    return new WorkingRow(reply.id, reply.teammateId, [], step ?? Resources.workingLabel, reply.chatId, 1, reply.id, reply.startedAt ?? reply.createdAt);
  }

  public static sameAll(first: readonly WorkingRow[], second: readonly WorkingRow[]): boolean {
    return first.length === second.length && first.every((row, index) => second[index]?.key === row.key);
  }

  private get key(): string {
    return JSON.stringify(this);
  }
}
