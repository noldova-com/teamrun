/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { DataRecord } from "@noldova/context.data";
import { MessageShape, type MessageShapeListParams, MessageShapes, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { MessageQuery } from "../../models/message-query.js";
import { MessageReach } from "../../models/message-reach.js";
import { TimedId } from "../../models/timed-id.js";
import { Resources } from "../../resources.js";
import type { MessageTable } from "./message-table.js";

export class MessageShapesReader {
  private readonly table: MessageTable;

  public constructor(table: MessageTable) {
    this.table = table;
  }

  public async readAsync(params: MessageShapeListParams): Promise<MessageShapes> {
    const start = Math.max(0, params.beforeSequence - params.limit);
    const records = await this.table.queryAsync(new MessageQuery(Resources.selectMessageShapes, [params.chatId, start, params.beforeSequence], MessageReach.none));
    return new MessageShapes(start, records.map(t => MessageShapesReader.shapeOf(t)));
  }

  private static shapeOf(record: DataRecord): MessageShape {
    const text = record.readNullableString(Resources.personText);
    return new MessageShape(TimedId.timeOf(record.readString(Resources.idColumn)), record.readInteger(ProtocolResources.lengthField),
      Object.isNull(text) ? null : text.split(Resources.textLineBreak).reduce((longest, t) => Math.max(longest, t.length), 0));
  }
}
