/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";

import type { Message } from "../models/message.js";
import { ReplyPart } from "../models/reply-part.js";
import { Resources } from "../resources.js";

export class ReplyDivision {
  public static steeredIntoOf(message: Message): string | null {
    return message.details.map(t => ReplyDivision.intoOf(t.payload)).find(t => !Object.isNull(t)) ?? null;
  }

  public static steeredAtOf(steer: Message): string {
    return steer.details.find(t => !Object.isNull(ReplyDivision.intoOf(t.payload)))?.createdAt ?? steer.createdAt;
  }

  public static partsOf(reply: Message, messages: readonly Message[]): readonly ReplyPart[] {
    const steers = messages.filter(t => ReplyDivision.steeredIntoOf(t) === reply.id).toSorted((a, b) => a.sequence - b.sequence);
    const parts: ReplyPart[] = [];
    let from = 0;
    for (const steer of steers) {
      const at = Date.parse(ReplyDivision.steeredAtOf(steer));
      const next = reply.details.findIndex((t, index) => index >= from && !t.isNested && Date.parse(t.createdAt) > at);
      const to = next < 0 ? reply.details.length : next;
      parts.push(new ReplyPart(reply.details.slice(from, to), steer));
      from = to;
    }
    return [...parts, new ReplyPart(reply.details.slice(from), null)];
  }

  private static intoOf(payload: JsonValue): string | null {
    const into = ReplyDivision.isJsonObject(payload) ? payload[Resources.steeredIntoField] : null;
    return Object.isString(into) ? into : null;
  }

  private static isJsonObject(value: JsonValue): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }
}
