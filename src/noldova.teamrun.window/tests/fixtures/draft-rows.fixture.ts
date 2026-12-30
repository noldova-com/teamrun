/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Draft, type DraftDiscardParams, type DraftReadParams, type DraftSaveParams, DraftState, DraftWrite, ErrorCode, type MessageAttachment } from "@noldova/teamrun.protocol";

import { RefusedError } from "./refused-error.fixture";
import { SampleData } from "./sample-data.fixture";

export class DraftRows {
  private readonly rows: Map<string, DraftState> = new Map();
  private readonly writes: Map<string, DraftWrite> = new Map();

  public get drafts(): readonly Draft[] {
    return [...this.rows.values()].map(t => t.draft).filter(t => !Object.isNull(t));
  }

  public draftOf(chatId: string): Draft | null {
    return this.rows.get(chatId)?.draft ?? null;
  }

  public read(params: DraftReadParams): DraftState {
    const lastWrite = this.writes.get(DraftRows.keyOf(params.chatId, params.windowKey)) ?? null;
    const draft = this.draftOf(params.chatId);
    if (!Object.isNull(params.unansweredId) && params.unansweredId !== lastWrite?.id)
      this.keep(params.chatId, Object.isNull(draft) ? null : new Draft(draft.chatId, draft.text, draft.attachments, [], draft.revision + 1, draft.updatedAt,
        draft.answeredFlags, draft.writeId));
    return new DraftState(this.revisionOf(params.chatId), this.draftOf(params.chatId), lastWrite);
  }

  public save(params: DraftSaveParams, files: () => readonly MessageAttachment[]): Draft {
    this.check(params);
    const draft = new Draft(params.chatId, params.text, files(), [], this.revisionOf(params.chatId) + 1, SampleData.timestamp,
      params.answeredFlags, params.write?.id ?? null);
    this.keep(params.chatId, draft);
    this.record(params, draft.attachments);
    return draft;
  }

  public discard(params: DraftDiscardParams): DraftState {
    this.check(params);
    this.keep(params.chatId, null);
    return new DraftState(this.revisionOf(params.chatId), null, this.record(params, []));
  }

  private check(params: DraftSaveParams | DraftDiscardParams): void {
    if (!Object.isNull(params.revision) && params.revision !== this.revisionOf(params.chatId))
      throw new RefusedError("The draft changed.", ErrorCode.Conflict, params.chatId);
  }

  private keep(chatId: string, draft: Draft | null): void {
    this.rows.set(chatId, new DraftState(this.revisionOf(chatId) + 1, draft, null));
  }

  private record(params: DraftSaveParams | DraftDiscardParams, files: readonly MessageAttachment[]): DraftWrite | null {
    if (Object.isNull(params.write))
      return null;
    const write = new DraftWrite(params.write.id, this.revisionOf(params.chatId), files);
    this.writes.set(DraftRows.keyOf(params.chatId, params.write.windowKey), write);
    return write;
  }

  private revisionOf(chatId: string): number {
    return this.rows.get(chatId)?.revision ?? 0;
  }

  private static keyOf(chatId: string, windowKey: string): string {
    return `${chatId} ${windowKey}`;
  }
}
