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
import { PersonFlag, PersonFlagsPayload } from "@noldova/teamrun.protocol";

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

  public async ofChatAsync(chatId: string, transaction?: SqlTransaction): Promise<PersonFlagsPayload> {
    return new PersonFlagsPayload(chatId, (await this.listAsync(transaction)).filter(t => t.chatId === chatId));
  }

  public async answeredAsync(chatId: string, ids: readonly string[], transaction?: SqlTransaction): Promise<readonly PersonFlag[]> {
    return ids.length === 0 ? [] : (await this.ofChatAsync(chatId, transaction)).flags.filter(t => ids.includes(t.id));
  }

  public async addAsync(flag: PersonFlag, transaction: SqlTransaction): Promise<void> {
    await transaction.executeAsync(new SqlQuery(Resources.insertPersonFlag, [flag.id, flag.chatId, flag.messageId, JSON.stringify(flag.toJson())]));
  }

  public async removeAsync(id: string, transaction: SqlTransaction): Promise<void> {
    await transaction.executeAsync(new SqlQuery(Resources.deletePersonFlag, [id]));
  }

  public async removeAnsweredAsync(chatId: string, ids: readonly string[], recipients: readonly (string | null)[],
    transaction: SqlTransaction): Promise<PersonFlagsPayload | null> {
    const answered = (await this.answeredAsync(chatId, ids, transaction)).filter(t => recipients.includes(t.teammateId));
    for (const flag of answered)
      await this.removeAsync(flag.id, transaction);
    return answered.length === 0 ? null : await this.ofChatAsync(chatId, transaction);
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

  public async promptOfAsync(chatId: string, teammateId: string | null, edits: ReadonlyMap<string, string>,
    answeredIds: readonly string[] = []): Promise<string> {
    const flags = (await this.listOfAsync(chatId, teammateId)).filter(t => t.chatId === chatId && !answeredIds.includes(t.id));
    return flags.length === 0 ? String.empty : Resources.transcriptSeparator + Resources.formatOpenPersonFlags(flags, edits);
  }
}
