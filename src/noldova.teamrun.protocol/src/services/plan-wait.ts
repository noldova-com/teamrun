/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";

import { DetailKind } from "../enums/detail-kind.js";
import { MessageAuthor } from "../enums/message-author.js";
import type { Message } from "../models/message.js";
import { Resources } from "../resources.js";
import { ReplyDivision } from "./reply-division.js";

export class PlanWait {
  public static goesOnAfter(message: Message, plan: Message): boolean {
    return ReplyDivision.steeredIntoOf(message) === plan.id || PlanWait.isReadBy(message, plan)
      || message.author === MessageAuthor.TeamRun && message.details.length > 0
      && message.details.every(t => t.kind === DetailKind.Note && PlanWait.isPassing(t.payload, plan));
  }

  private static isReadBy(message: Message, plan: Message): boolean {
    return message.author === MessageAuthor.Provider
      && message.details.some(t => PlanWait.isJsonObject(t.payload) && t.payload[Resources.readByField] === plan.id);
  }

  private static isPassing(payload: JsonValue, plan: Message): boolean {
    if (!PlanWait.isJsonObject(payload))
      return false;
    const source = payload[Resources.sourceField];
    return Object.isString(source) && (Resources.planPassingSources.includes(source)
      || source === Resources.sessionResetSource && PlanWait.isOfAnother(payload[Resources.teammateIdField], plan));
  }

  private static isOfAnother(teammateId: JsonValue | undefined, plan: Message): boolean {
    return Object.isString(teammateId) && !Object.isNull(plan.teammateId) && teammateId !== plan.teammateId;
  }

  private static isJsonObject(value: JsonValue): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }
}
