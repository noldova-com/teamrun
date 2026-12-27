/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { randomUUID } from "node:crypto";
import "@noldova/context.core";

import type { LocalChatMessage } from "../../models/local-chat-message.js";
import type { LocalToolCall } from "../../models/local-tool-call.js";

export class LocalCallIds {
  private readonly used: Set<string> = new Set<string>();

  public noteEarlier(history: readonly LocalChatMessage[]): void {
    for (const call of history.flatMap(t => t.toolCalls))
      this.used.add(call.id);
  }

  public take(calls: readonly LocalToolCall[]): readonly LocalToolCall[] {
    return calls.map(call => {
      const taken = call.id.length === 0 || this.used.has(call.id) ? call.withId(`call_${randomUUID()}`) : call;
      this.used.add(taken.id);
      return taken;
    });
  }
}
