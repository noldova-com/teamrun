/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";
import { SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";
import { PersonFlag } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";

export class PersonFlagStore {
  private readonly context: DatabaseContext;

  public constructor(context: DatabaseContext) {
    this.context = context;
  }

  public async listAsync(transaction?: SqlTransaction): Promise<readonly PersonFlag[]> {
    return (await (transaction ?? this.context.database.connection).queryAsync(new SqlQuery(Resources.selectPersonFlags)))
      .map(t => PersonFlag.fromReader(JsonReader.parse(t.readString(Resources.jsonColumn))));
  }

  public async listOfAsync(chatId: string, teammateId: string | null, transaction?: SqlTransaction): Promise<readonly PersonFlag[]> {
    return (await this.listAsync(transaction)).filter(t => t.teammateId === teammateId && (!Object.isNull(teammateId) || t.chatId === chatId));
  }

  public async addAsync(flag: PersonFlag, transaction: SqlTransaction): Promise<void> {
    await transaction.executeAsync(new SqlQuery(Resources.insertPersonFlag, [flag.id, flag.chatId, flag.messageId, JSON.stringify(flag.toJson())]));
  }

  public async removeAsync(id: string, transaction: SqlTransaction): Promise<void> {
    await transaction.executeAsync(new SqlQuery(Resources.deletePersonFlag, [id]));
  }

  public async removeTeammateAsync(teammateId: string, transaction: SqlTransaction): Promise<void> {
    for (const flag of (await this.listAsync(transaction)).filter(t => t.teammateId === teammateId))
      await this.removeAsync(flag.id, transaction);
  }

  public async removeMessageAsync(messageId: string, transaction: SqlTransaction): Promise<void> {
    await transaction.executeAsync(new SqlQuery(Resources.deleteMessagePersonFlags, [messageId]));
  }

  public async removeChatAsync(chatId: string, transaction: SqlTransaction): Promise<void> {
    await transaction.executeAsync(new SqlQuery(Resources.deleteChatPersonFlags, [chatId]));
  }

  public async promptOfAsync(chatId: string, teammateId: string | null, edits: ReadonlyMap<string, string>): Promise<string> {
    const flags = (await this.listOfAsync(chatId, teammateId)).filter(t => t.chatId === chatId);
    return flags.length === 0 ? String.empty : Resources.transcriptSeparator + Resources.formatOpenPersonFlags(flags, edits);
  }
}
