/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type Event, EventName, Message, MessagesMovedPayload } from "@noldova/teamrun.protocol";

export class ShownRows {
  private readonly rows: Map<number, string> = new Map();
  private readonly chatId: string;

  public constructor(chatId: string) {
    this.chatId = chatId;
  }

  public static after(chatId: string, events: readonly Event[]): string {
    const shown = new ShownRows(chatId);
    for (const event of events)
      shown.take(event);
    return shown.text;
  }

  private get text(): string {
    return [...this.rows].toSorted(([t], [u]) => t - u).map(([sequence, id]) => `${sequence}:${id}`).join();
  }

  private take(event: Event): void {
    if (event.name === EventName.MessagesMoved) {
      const moved = MessagesMovedPayload.fromJson(event.payload);
      if (moved.chatId === this.chatId)
        moved.messages.forEach(t => this.rows.set(t.sequence, t.id));
    }
    if (event.name !== EventName.MessageCreated && event.name !== EventName.MessageUpdated)
      return;
    const message = Message.fromJson(event.payload);
    if (message.chatId === this.chatId)
      this.rows.set(message.sequence, message.id);
  }
}
