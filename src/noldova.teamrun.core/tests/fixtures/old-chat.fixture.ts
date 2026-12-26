/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { SqlQuery } from "@noldova/context.data.sql";
import { Resources } from "@noldova/teamrun.core";
import { Chat, type ChatInheritance } from "@noldova/teamrun.protocol";

import type { CoreHost } from "./core-host.fixture.js";

export class OldChat {
  public static async createAsync(host: CoreHost, left: ChatInheritance): Promise<Chat> {
    const chat = await host.createChatAsync();
    await OldChat.leaveAsync(host, chat, left);
    return Chat.fromJson({ ...chat.toJson(), inheritance: left.toJson() });
  }

  public static async leaveAsync(host: CoreHost, chat: Chat, left: ChatInheritance): Promise<void> {
    await host.context.database.connection.executeAsync(new SqlQuery(Resources.updateChat,
      [JSON.stringify({ ...chat.toJson(), inheritance: left.toJson() }), chat.updatedAt, chat.id]));
  }
}
