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

export class WholeReadSearch {
  private static readonly selectMessages: string =
    `SELECT m.json FROM messages m, json_each(m.json, '$.details') d WHERE json_extract(d.value, '$.kind') = '${DetailKind.Text}' `
    + "AND lower(json_extract(d.value, '$.text')) LIKE ? ESCAPE '\\' GROUP BY m.id ORDER BY m.updatedAt DESC";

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

  public static describe(chatId: string, messageId: string | null, snippet: string): string {
    return `${chatId} ${messageId}: ${snippet}`;
  }
}
