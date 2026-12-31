/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import "@noldova/context.core";
import { SqlQuery } from "@noldova/context.data.sql";
import { JsonReader } from "@noldova/context.json";
import { WorkCheck } from "@noldova/teamrun.protocol";

import type { IEngineCallbacks } from "../../interfaces/i-engine-callbacks.js";
import { CheckerFault } from "../../models/checker-fault.js";
import { KeptCheck } from "../../models/kept-check.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";

export class WorkCheckStore {
  private readonly context: DatabaseContext;
  private readonly callbacks: IEngineCallbacks;

  public constructor(context: DatabaseContext, callbacks: IEngineCallbacks) {
    this.context = context;
    this.callbacks = callbacks;
  }

  public async listAsync(chatId: string): Promise<readonly KeptCheck[]> {
    const rows = await this.context.database.connection.queryAsync(new SqlQuery(Resources.selectWorkChecks, [chatId]));
    return rows.map(t => WorkCheckStore.read(t.readString(Resources.jsonColumn)));
  }

  public async findAsync(messageId: string): Promise<KeptCheck | null> {
    return (await this.rowsOfAsync(messageId)).at(0) ?? null;
  }

  public async readAgainAsync(kept: KeptCheck): Promise<KeptCheck> {
    return (await this.rowsOfAsync(kept.check.messageId)).reduce((_, t) => t, kept);
  }

  public async saveAsync(kept: KeptCheck): Promise<void> {
    const json = JSON.stringify({
      check: kept.check.toJson(), folder: kept.folder, marks: [...kept.marks].map(([path, mark]) => ({ path, mark })),
      open: kept.open.map(t => ({ number: t.number, file: t.file, line: t.line, text: t.text, reply: t.reply }))
    });
    const { messageId, chatId } = kept.check;
    const isChanged = await this.context.database.connection.runInTransactionAsync(async transaction => {
      await this.callbacks.requireMessageAsync(messageId, transaction);
      await transaction.executeAsync(new SqlQuery(Resources.saveWorkCheck, [messageId, chatId, json]));
      return await this.context.workResults.keepCheckAsync(kept.check, transaction);
    });
    if (isChanged)
      this.context.workResults.noteChanged(chatId);
  }

  public async deleteAsync({ messageId, chatId }: WorkCheck): Promise<void> {
    const isChanged = await this.context.database.connection.runInTransactionAsync(async transaction => {
      await transaction.executeAsync(new SqlQuery(Resources.deleteWorkCheck, [messageId]));
      return await this.context.workResults.removeCheckAsync(messageId, transaction);
    });
    if (isChanged)
      this.context.workResults.noteChanged(chatId);
  }

  public async trustsAsync(folder: string, commandsKey: string): Promise<boolean> {
    const rows = await this.context.database.connection.queryAsync(new SqlQuery(Resources.selectTrustedCommands, [folder, commandsKey]));
    return rows.length > 0;
  }

  public trustAsync(folder: string, commandsKey: string): Promise<void> {
    return this.executeAsync(Resources.saveTrustedCommands, [folder, commandsKey]);
  }

  private async rowsOfAsync(messageId: string): Promise<readonly KeptCheck[]> {
    const rows = await this.context.database.connection.queryAsync(new SqlQuery(Resources.selectWorkCheck, [messageId]));
    return rows.map(t => WorkCheckStore.read(t.readString(Resources.jsonColumn)));
  }

  private async executeAsync(text: string, values: readonly string[]): Promise<void> {
    await this.context.database.connection.runInTransactionAsync(transaction => transaction.executeAsync(new SqlQuery(text, values)));
  }

  private static read(json: string): KeptCheck {
    const reader = JsonReader.parse(json);
    const marks = reader.readObjectArray(Resources.marksField).map((t): [string, string | null] => [t.readString(Resources.pathField),
      t.readNullableString(Resources.markField)]);
    const open = reader.readObjectArray(Resources.openField).map(t => new CheckerFault(t.readInteger(Resources.workCheckNumberField),
      t.readString(Resources.workCheckFileField), t.readNullableInteger(Resources.workCheckLineField), t.readString(Resources.textField),
      t.readNullableString(Resources.replyField)));
    return new KeptCheck(WorkCheck.fromReader(reader.readObject(Resources.checkField)), reader.readString(Resources.folderField), new Map(marks), open);
  }
}
