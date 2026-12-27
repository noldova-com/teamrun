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
    return ReplyDivision.steeredIntoOf(message) === plan.id || message.author === MessageAuthor.TeamRun && message.details.length > 0
      && message.details.every(t => t.kind === DetailKind.Note && PlanWait.isPassing(t.payload));
  }

  private static isPassing(payload: JsonValue): boolean {
    const source = PlanWait.isJsonObject(payload) ? payload[Resources.sourceField] : null;
    return Object.isString(source) && Resources.planPassingSources.includes(source);
  }

  private static isJsonObject(value: JsonValue): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }
}
