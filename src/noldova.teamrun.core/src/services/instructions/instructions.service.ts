/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import "@noldova/context.core";
import { ChangeOperation } from "@noldova/context.data";
import { SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";
import { ErrorCode, Event, EventName, Instruction, type InstructionEditParams, InstructionKey, type InstructionKeyParams } from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import { ChangeEntity } from "../../enums/change-entity.js";
import type { IEventSink } from "../../interfaces/i-event-sink.js";
import type { IInstructionsService } from "../../interfaces/i-instructions.service.js";
import { StoredInstructionEdit } from "../../models/stored-instruction-edit.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";

// Settings › Instructions: every text TeamRun adds for teammates, its default and the person's edit. One edit applies to every teammate.
export class InstructionsService implements IInstructionsService {
  private readonly context: DatabaseContext;
  private readonly events: IEventSink;

  public constructor(context: DatabaseContext, events: IEventSink) {
    this.context = context;
    this.events = events;
  }

  public async listAsync(): Promise<readonly Instruction[]> {
    const edits = new Map((await this.context.instructionEdits.readAllAsync()).map(t => [t.key, t]));
    return Object.values(InstructionKey).map(t => InstructionsService.instructionOf(t, edits.get(t) ?? null));
  }

  // Saves the person's text: a locked instruction, or a text that drops one of its variables or names one TeamRun doesn't fill in, is refused, and a
  // text equal to the default removes the edit.
  public async editAsync(params: InstructionEditParams): Promise<Instruction> {
    const defaultText = Resources.instructionDefaultOf(params.key);
    if (Resources.lockedInstructions.has(params.key))
      throw new ServiceException(ErrorCode.InvalidParams, Resources.formatInstructionLocked(Resources.instructionNames[params.key]), [params.key]);
    const variables = InstructionsService.variablesOf(defaultText);
    const named = InstructionsService.variablesOf(params.text);
    const missing = variables.filter(t => !named.includes(t));
    if (missing.length > 0)
      throw new ServiceException(ErrorCode.InvalidParams, Resources.formatInstructionVariablesMissing(missing), [params.key]);
    const unknown = named.filter(t => !variables.includes(t));
    if (unknown.length > 0)
      throw new ServiceException(ErrorCode.InvalidParams, Resources.formatInstructionVariablesUnknown(unknown, variables), [params.key]);
    if (params.text === defaultText) {
      await this.removeAsync([params.key]);
      return InstructionsService.instructionOf(params.key, null);
    }
    const edit = new StoredInstructionEdit(params.key, params.text, defaultText, new Date().toISOString());
    await this.context.database.connection.runInTransactionAsync(async transaction => this.writeAsync(edit, transaction));
    this.publishChanged();
    return InstructionsService.instructionOf(params.key, edit);
  }

  // Brings back the default of one instruction, or of every one when no key is given.
  public async resetAsync(params: InstructionKeyParams): Promise<void> {
    await this.removeAsync(Object.isNull(params.key) ? (await this.context.instructionEdits.readAllAsync()).map(t => t.key) : [params.key]);
  }

  // Keeps the person's text over a changed default: its base becomes the current default, so it is marked no more.
  public async keepAsync(params: InstructionKeyParams): Promise<Instruction> {
    const key = params.key;
    if (Object.isNull(key))
      throw new ServiceException(ErrorCode.InvalidParams, Resources.instructionKeepNeedsKey, [Resources.keyColumn]);
    const kept = await this.context.database.connection.runInTransactionAsync(async transaction => {
      const current = (await this.context.instructionEdits.readAllAsync(transaction)).find(t => t.key === key);
      if (Object.isUndefined(current))
        throw new ServiceException(ErrorCode.InvalidParams, Resources.formatInstructionNotEdited(Resources.instructionNames[key]), [key]);
      const edit = new StoredInstructionEdit(current.key, current.text, Resources.instructionDefaultOf(current.key), current.editedAt);
      await this.writeAsync(edit, transaction, current);
      return edit;
    });
    this.publishChanged();
    return InstructionsService.instructionOf(kept.key, kept);
  }

  private async writeAsync(edit: StoredInstructionEdit, transaction: SqlTransaction, current: StoredInstructionEdit | null = null): Promise<void> {
    const existing = current ?? (await this.context.instructionEdits.readAllAsync(transaction)).find(t => t.key === edit.key) ?? null;
    await transaction.executeAsync(new SqlQuery(Resources.upsertInstructionEdit, [edit.key, edit.text, edit.baseText, edit.editedAt]));
    const operation = Object.isNull(existing) ? ChangeOperation.Insert : ChangeOperation.Update;
    await this.context.database.changeFeed.appendAsync(ChangeEntity.InstructionEdit, edit.key, operation,
      JSON.stringify(InstructionsService.instructionOf(edit.key, edit).toJson()), transaction);
  }

  private async removeAsync(keys: readonly InstructionKey[]): Promise<void> {
    await this.context.database.connection.runInTransactionAsync(async transaction => {
      const edited = new Set((await this.context.instructionEdits.readAllAsync(transaction)).map(t => t.key));
      for (const key of keys.filter(t => edited.has(t))) {
        await transaction.executeAsync(new SqlQuery(Resources.deleteInstructionEdit, [key]));
        await this.context.recordDeletionAsync(ChangeEntity.InstructionEdit, key, transaction);
      }
    });
    this.publishChanged();
  }

  private publishChanged(): void {
    this.events.publish(new Event(EventName.InstructionsChanged, null));
  }

  private static instructionOf(key: InstructionKey, edit: StoredInstructionEdit | null): Instruction {
    const defaultText = Resources.instructionDefaultOf(key);
    const locked = Resources.lockedInstructions.has(key);
    const kept = locked || Object.isNull(edit) ? null : edit;
    return new Instruction(key, Resources.instructionNames[key], Resources.instructionTimes[key], defaultText, Object.isNull(kept) ? null : kept.text,
      Object.isNull(kept) ? null : kept.baseText, locked, InstructionsService.variablesOf(defaultText));
  }

  private static variablesOf(text: string): readonly string[] {
    return [...new Set([...text.matchAll(Resources.instructionVariablePattern)].map(t => t[1] ?? String.empty))];
  }
}
