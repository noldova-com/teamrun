/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { Message } from "@noldova/teamrun.protocol";

export class ReplySession {
  public readonly chatId: string;
  public readonly teammateId: string;
  public readonly replyId: string;
  public readonly sequence: number;
  public readonly providerId: string;
  public readonly isKept: boolean;

  public constructor(chatId: string, teammateId: string, replyId: string, sequence: number, providerId: string, isKept: boolean) {
    this.chatId = chatId;
    this.teammateId = teammateId;
    this.replyId = replyId;
    this.sequence = sequence;
    this.providerId = providerId;
    this.isKept = isKept;
  }

  private isBeside(other: ReplySession): boolean {
    return this.chatId === other.chatId && this.teammateId === other.teammateId;
  }

  private static ofMessage(message: Message): ReplySession | null {
    const provenance = message.provenance;
    return Object.isNull(provenance) || Object.isNull(provenance.nativeSessionId) || Object.isNull(provenance.providerId) || Object.isNull(message.teammateId)
      ? null : new ReplySession(message.chatId, message.teammateId, message.id, message.sequence, provenance.providerId, !Object.isNull(message.endedAt));
  }

  public static merge(all: readonly ReplySession[], message: Message): readonly ReplySession[] {
    const others = all.filter(t => t.replyId !== message.id);
    const next = ReplySession.ofMessage(message);
    if (Object.isNull(next))
      return others.length === all.length ? all : others;
    if (others.some(t => t.isBeside(next) && t.isKept && t.sequence > next.sequence))
      return others;
    return [...others.filter(t => !next.isKept || !t.isBeside(next) || t.sequence > next.sequence), next];
  }
}
