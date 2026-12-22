/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type SqlConnection, SqlQuery } from "@noldova/context.data.sql";
import { JsonReader } from "@noldova/context.json";
import { Resources } from "@noldova/teamrun.core";
import { Chat, DetailKind, Message } from "@noldova/teamrun.protocol";

import { FoundText } from "./found-text.fixture.js";

export class WholeReadSearch {
  private static readonly selectMessages: string =
    `SELECT m.json FROM messages m, json_each(m.json, '$.details') d WHERE json_extract(d.value, '$.kind') = '${DetailKind.Text}' `
    + "AND lower(json_extract(d.value, '$.text')) LIKE ? ESCAPE '\\' GROUP BY m.id ORDER BY m.updatedAt DESC";

  private static readonly selectAll: string = "SELECT json FROM messages ORDER BY rowid DESC";

  private readonly connection: SqlConnection;

  public constructor(connection: SqlConnection) {
    this.connection = connection;
  }

  public async findAsync(query: string): Promise<readonly string[]> {
    const pattern = Resources.formatLikePattern(query);
    const hits = new Map<string, string>();
    for (const record of await this.connection.queryAsync(new SqlQuery(Resources.selectChatsByTitle, [pattern]))) {
      const chat = Chat.fromJson(JsonReader.parse(record.readString("json")).toJson());
      hits.set(chat.id, WholeReadSearch.describe(chat.id, null, chat.title));
    }
    for (const record of await this.connection.queryAsync(new SqlQuery(WholeReadSearch.selectMessages, [pattern]))) {
      const message = Message.fromJson(JsonReader.parse(record.readString("json")).toJson());
      const text = message.details.filter(t => t.kind === DetailKind.Text).map(t => t.text).join(" ");
      if (!hits.has(message.chatId))
        hits.set(message.chatId, WholeReadSearch.describe(message.chatId, message.id, Resources.formatSnippet(text, query)));
    }
    return [...hits.values()].toSorted();
  }

  public async findMessagesAsync(query: string): Promise<readonly string[]> {
    const messages = (await this.connection.queryAsync(new SqlQuery(WholeReadSearch.selectAll, [])))
      .map(t => Message.fromJson(JsonReader.parse(t.readString("json")).toJson()));
    return messages.map(t => new FoundText(t, t.details.filter(u => u.kind === DetailKind.Text).map(u => u.text).join(" ")))
      .filter(t => t.text.toLowerCase().includes(query.toLowerCase()))
      .map(t => WholeReadSearch.describe(t.message.chatId, t.message.id, Resources.formatSnippet(t.text, query)));
  }

  public static describe(chatId: string, messageId: string | null, snippet: string): string {
    return `${chatId} ${messageId}: ${snippet}`;
  }
}
