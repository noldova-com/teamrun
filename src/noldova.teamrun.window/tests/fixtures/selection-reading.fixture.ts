/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ChatStoreService } from "../../src/app/services/chat-store.service";

export class SelectionReading {
  public readonly selectedConversationId: string | null;
  public readonly shownConversationId: string | null;
  public readonly selectedProjectId: string | null;
  public readonly isHistoryLoaded: boolean;

  public constructor(selectedConversationId: string | null, shownConversationId: string | null, selectedProjectId: string | null, isHistoryLoaded: boolean) {
    this.selectedConversationId = selectedConversationId;
    this.shownConversationId = shownConversationId;
    this.selectedProjectId = selectedProjectId;
    this.isHistoryLoaded = isHistoryLoaded;
  }

  public static of(store: ChatStoreService, conversationId: string): SelectionReading {
    return new SelectionReading(store.selectedConversationId(), store.shownConversationId(), store.selectedProjectId(), store.isHistoryLoaded(conversationId));
  }
}
