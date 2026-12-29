/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonReader, type JsonObject } from "@noldova/context.json";

import { MessageDelivery } from "../enums/message-delivery.js";
import { SteerHold } from "../enums/steer-hold.js";
import { Resources } from "../resources.js";
import { ContentClip } from "./content-clip.js";
import { MessageSendParams } from "./methods/message-send-params.js";

export class WaitingMessage {
  public readonly id: string;
  public readonly delivery: MessageDelivery;
  public readonly message: MessageSendParams;
  public readonly createdAt: string;
  public readonly failure: string | null;
  public readonly fromOutside: boolean;
  public readonly clips: readonly ContentClip[];
  public readonly hold: SteerHold | null;
  public readonly isGoing: boolean;

  public constructor(id: string, delivery: MessageDelivery, message: MessageSendParams, createdAt: string, failure: string | null = null,
    fromOutside: boolean = false, clips: readonly ContentClip[] = [], hold: SteerHold | null = null, isGoing: boolean = false) {
    ArgumentException.throwIfNullOrWhitespace(id, Resources.idField);
    ArgumentException.throwIfNullOrWhitespace(createdAt, Resources.createdAtField);
    if (!Object.isNull(message.senderToken))
      throw new ArgumentException(Resources.waitingFromPersonOnly, Resources.messageField);
    if (!Object.isNull(failure))
      ArgumentException.throwIfNullOrWhitespace(failure, Resources.failureField);

    this.id = id;
    this.delivery = delivery;
    this.message = message;
    this.createdAt = createdAt;
    this.failure = failure;
    this.fromOutside = fromOutside;
    this.clips = [...clips];
    this.hold = hold;
    this.isGoing = isGoing;
  }

  public get chatId(): string {
    return this.message.chatId;
  }

  public withDelivery(delivery: MessageDelivery): WaitingMessage {
    return new WaitingMessage(this.id, delivery, this.message, this.createdAt, this.failure, this.fromOutside, this.clips);
  }

  public withMessage(message: MessageSendParams, fromOutside: boolean = this.fromOutside): WaitingMessage {
    return new WaitingMessage(this.id, this.delivery, message, this.createdAt, null, fromOutside);
  }

  public withFailure(failure: string): WaitingMessage {
    return new WaitingMessage(this.id, this.delivery, this.message, this.createdAt, failure, this.fromOutside, this.clips);
  }

  public withHold(hold: SteerHold | null): WaitingMessage {
    return hold === this.hold ? this
      : new WaitingMessage(this.id, this.delivery, this.message, this.createdAt, this.failure, this.fromOutside, this.clips, hold, this.isGoing);
  }

  public withGoing(): WaitingMessage {
    return new WaitingMessage(this.id, this.delivery, this.message, this.createdAt, this.failure, this.fromOutside, this.clips, this.hold, true);
  }

  public static fromJson(value: unknown, path?: string): WaitingMessage {
    return WaitingMessage.fromReader(JsonReader.fromValue(value, path));
  }

  public static fromReader(reader: JsonReader): WaitingMessage {
    const message = reader.readObject(Resources.messageField);
    return new WaitingMessage(
      reader.readNonBlankString(Resources.idField),
      reader.readOneOf(Resources.deliveryField, Object.values(MessageDelivery)),
      MessageSendParams.fromReader(message),
      reader.readNonBlankString(Resources.createdAtField),
      reader.hasField(Resources.failureField) ? reader.readNonBlankString(Resources.failureField) : null,
      reader.hasField(Resources.fromOutsideField) && reader.readBoolean(Resources.fromOutsideField),
      reader.hasField(Resources.clipsField) ? reader.readObjectArray(Resources.clipsField).map(t => ContentClip.fromReader(t)) : [],
      reader.hasField(Resources.holdField) ? reader.readOneOf(Resources.holdField, Object.values(SteerHold)) : null,
      reader.hasField(Resources.goingField) && reader.readBoolean(Resources.goingField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.idField]: this.id,
      [Resources.chatIdField]: this.chatId,
      [Resources.deliveryField]: this.delivery,
      [Resources.messageField]: this.message.toJson(),
      [Resources.createdAtField]: this.createdAt,
      ...(Object.isNull(this.failure) ? {} : { [Resources.failureField]: this.failure }),
      ...(this.fromOutside ? { [Resources.fromOutsideField]: true } : {}),
      ...(this.clips.length === 0 ? {} : { [Resources.clipsField]: this.clips.map(t => t.toJson()) }),
      ...(Object.isNull(this.hold) ? {} : { [Resources.holdField]: this.hold }),
      ...(this.isGoing ? { [Resources.goingField]: true } : {})
    };
  }
}
