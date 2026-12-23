/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { Message } from "@noldova/teamrun.protocol";

import type { MessageMove } from "./message-move.js";

export class MovedMessages {
  private readonly moves: readonly MessageMove[];

  public readonly chatId: string;
  public readonly messages: readonly Message[];

  public constructor(chatId: string, moves: readonly MessageMove[], messages: readonly Message[]) {
    this.chatId = chatId;
    this.moves = moves;
    this.messages = messages;
  }

  public get isEmpty(): boolean {
    return this.moves.length === 0;
  }

  public placed(message: Message): Message {
    const move = this.moves.find(t => t.messageId === message.id);
    return Object.isUndefined(move) ? message : message.withSequence(move.to);
  }

  public placeOf(place: number): number {
    return Math.max(place, ...this.moves.filter(t => t.from < place).map(t => t.to + 1));
  }
}
