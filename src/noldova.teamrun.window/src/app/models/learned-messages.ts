/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type Message, MessageAuthor } from "@noldova/teamrun.protocol";

import { SessionResetNote } from "./session-reset-note";

export class LearnedMessages {
  private readonly chats: Map<string, Map<string, Message>> = new Map();

  public remember(messages: readonly Message[]): void {
    for (const message of messages) {
      if (message.author === MessageAuthor.Provider)
        this.chatOf(message.chatId).set(message.id, message.withDetails([]));
      else if (!Object.isNull(SessionResetNote.of(message)))
        this.chatOf(message.chatId).set(message.id, message);
    }
  }

  public removeFrom(conversationId: string, sequence: number): readonly Message[] {
    const remaining = [...this.chats.get(conversationId)?.values() ?? []].filter(t => t.sequence < sequence);
    this.chats.delete(conversationId);
    this.remember(remaining);
    return remaining;
  }

  private chatOf(conversationId: string): Map<string, Message> {
    const held = this.chats.get(conversationId);
    if (!Object.isUndefined(held))
      return held;
    const created = new Map<string, Message>();
    this.chats.set(conversationId, created);
    return created;
  }
}
