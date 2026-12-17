/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type WritableSignal, signal } from "@angular/core";

import "@noldova/context.core";
import type { Message } from "@noldova/teamrun.protocol";

import type { ConversationHistorySource } from "./conversation-history-source";
import { HistoryReadQueue } from "./history-read-queue";
import type { MessageIndexEntry } from "./message-index-entry";
import type { ReadingPosition } from "./reading-position";

export class ConversationWindow {
  public readonly conversationId: string;
  public readonly history: WritableSignal<ConversationHistorySource | null> = signal(null);
  public readonly index: WritableSignal<readonly MessageIndexEntry[]> = signal([]);
  public readonly pendingPosition: WritableSignal<ReadingPosition | null> = signal(null);
  public readonly askedReplyIds: WritableSignal<ReadonlySet<string>> = signal(new Set());
  public readonly isLoaded: WritableSignal<boolean> = signal(false);
  public readonly reads: HistoryReadQueue = new HistoryReadQueue();
  public readonly rests: Message[] = [];
  public isReadingRests: boolean = false;
  public holders: number = 0;
  public generation: number = 0;
  public loading: Promise<boolean> | null = null;

  public constructor(conversationId: string) {
    this.conversationId = conversationId;
  }

  public holds(messageId: string): boolean {
    const history = this.history();
    return !Object.isNull(history) && !Object.isNull(history.find(messageId));
  }

  public rememberAsked(replyIds: readonly string[]): void {
    const added = replyIds.filter(t => !this.askedReplyIds().has(t));
    if (added.length > 0)
      this.askedReplyIds.update(t => new Set([...t, ...added]));
  }
}
