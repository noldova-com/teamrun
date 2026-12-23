/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import { JsonReader, type JsonObject } from "@noldova/context.json";

import { UrgentDelivery } from "../../enums/urgent-delivery.js";
import { Resources } from "../../resources.js";
import { Message } from "../message.js";

export class MessageSendResult {
  public readonly sent: Message;
  public readonly replies: readonly Message[];
  public readonly wakeId: string | null;
  public readonly addressedTeammateIds: readonly string[] | null;
  public readonly urgentDelivery: UrgentDelivery | null;

  public constructor(sent: Message, replies: readonly Message[], wakeId: string | null = null, addressedTeammateIds: readonly string[] | null = null,
    urgentDelivery: UrgentDelivery | null = null) {
    if (!Object.isNull(wakeId))
      ArgumentException.throwIfNullOrWhitespace(wakeId, Resources.wakeIdField);

    this.sent = sent;
    this.replies = [...replies];
    this.wakeId = wakeId;
    this.addressedTeammateIds = Object.isNull(addressedTeammateIds) ? null : [...addressedTeammateIds];
    this.urgentDelivery = urgentDelivery;
  }

  public static fromJson(value: unknown, path?: string): MessageSendResult {
    const reader = JsonReader.fromValue(value, path);
    const sent = reader.readObject(Resources.sentField);
    return new MessageSendResult(Message.fromReader(sent),
      reader.readObjectArray(Resources.repliesField).map(t => Message.fromReader(t)),
      reader.hasField(Resources.wakeIdField) ? reader.readNonBlankString(Resources.wakeIdField) : null,
      reader.hasField(Resources.addressedTeammateIdsField) ? reader.readStringArray(Resources.addressedTeammateIdsField) : null,
      reader.hasField(Resources.urgentDeliveryField) ? reader.readOneOf(Resources.urgentDeliveryField, Object.values(UrgentDelivery)) : null);
  }

  public toJson(): JsonObject {
    return {
      [Resources.sentField]: this.sent.toJson(),
      [Resources.repliesField]: this.replies.map(t => t.toJson()),
      ...(Object.isNull(this.wakeId) ? {} : { [Resources.wakeIdField]: this.wakeId }),
      ...(Object.isNull(this.addressedTeammateIds) ? {} : { [Resources.addressedTeammateIdsField]: [...this.addressedTeammateIds] }),
      ...(Object.isNull(this.urgentDelivery) ? {} : { [Resources.urgentDeliveryField]: this.urgentDelivery })
    };
  }
}
