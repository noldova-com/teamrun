/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { SqlQuery } from "@noldova/context.data.sql";
import { Resources } from "@noldova/teamrun.core";
import { type Chat, ChatMemberParams, OrganizationChat, type Teammate } from "@noldova/teamrun.protocol";

import type { CoreHost } from "./core-host.fixture.js";

export class EarlierOrganizationChat {
  public static async takeAsync(host: CoreHost, chat: Chat, own: Teammate, ...others: readonly Teammate[]): Promise<void> {
    for (const teammate of [own, ...others])
      await host.chats.addMemberAsync(new ChatMemberParams(chat.id, teammate.id));
    await host.context.database.connection.executeAsync(new SqlQuery("UPDATE chats SET json = json_set(json, '$.organizationChat', json(?)) WHERE id = ?",
      [JSON.stringify(new OrganizationChat(Resources.defaultOrganizationId, own.id).toJson()), chat.id]));
  }

  public static async storedMembersAsync(host: CoreHost, chat: Chat): Promise<number> {
    return (await host.context.database.connection.queryAsync(new SqlQuery("SELECT teammateId FROM chatTeammates WHERE chatId = ?", [chat.id]))).length;
  }
}
