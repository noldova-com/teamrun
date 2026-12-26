/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../../resources.js";
import { WaitingMessage } from "../waiting-message.js";
import { MessageSendResult } from "./message-send-result.js";

export class MessageSendOutcome {
  public readonly result: MessageSendResult | null;
  public readonly waiting: WaitingMessage | null;

  private constructor(result: MessageSendResult | null, waiting: WaitingMessage | null) {
    this.result = result;
    this.waiting = waiting;
  }

  public static ofSent(result: MessageSendResult): MessageSendOutcome {
    return new MessageSendOutcome(result, null);
  }

  public static ofWaiting(waiting: WaitingMessage): MessageSendOutcome {
    return new MessageSendOutcome(null, waiting);
  }

  public static fromJson(value: unknown, path?: string): MessageSendOutcome {
    const reader = JsonReader.fromValue(value, path);
    return reader.hasField(Resources.waitingField) ? MessageSendOutcome.ofWaiting(WaitingMessage.fromReader(reader.readObject(Resources.waitingField)))
      : MessageSendOutcome.ofSent(MessageSendResult.fromJson(value, path));
  }

  public toJson(): JsonObject {
    return { ...this.result?.toJson(), ...(Object.isNull(this.waiting) ? {} : { [Resources.waitingField]: this.waiting.toJson() }) };
  }
}
