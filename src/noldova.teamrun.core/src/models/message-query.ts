/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { DataValue } from "@noldova/context.data";
import { SqlQuery } from "@noldova/context.data.sql";
import { Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";
import { MessageReach } from "./message-reach.js";

export class MessageQuery {
  public readonly query: SqlQuery;
  public readonly reach: MessageReach;

  public constructor(statement: string, parameters: readonly DataValue[], reach: MessageReach) {
    this.query = new SqlQuery(statement, parameters);
    this.reach = reach;
  }

  public static ofPage(statement: string, chatId: string, sequence: number | null, limit: number,
    readLength: number = Resources.messageReadLength, messageLength: number = ProtocolResources.messagePageLength): MessageQuery {
    const values = Object.isNull(sequence) ? [chatId] : [chatId, sequence];
    return new MessageQuery(statement, [...values, messageLength, ...values, limit, readLength], MessageReach.ofChat(chatId));
  }
}
