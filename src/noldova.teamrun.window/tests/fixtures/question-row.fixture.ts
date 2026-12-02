/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { QuestionDraft } from "../../src/app/models/question-draft";
import type { ChatStoreService } from "../../src/app/services/chat-store.service";

export class QuestionRowFixture {
  private readonly store: () => ChatStoreService;
  private readonly row: () => HTMLElement | undefined;
  private readonly conversationId: string;
  private readonly messageId: string;
  private readonly approvalId: string;

  public constructor(store: () => ChatStoreService, row: () => HTMLElement | undefined, conversationId: string, messageId: string, approvalId: string) {
    this.store = store;
    this.row = row;
    this.conversationId = conversationId;
    this.messageId = messageId;
    this.approvalId = approvalId;
  }

  public card(): Element | null {
    return this.row()?.querySelector("nol-teamrun-question-card") ?? null;
  }

  public field(selector: string): HTMLInputElement {
    const found = this.card()?.querySelector<HTMLInputElement>(selector);
    if (Object.isNullOrUndefined(found))
      throw new Error(`The question card has no ${selector}.`);
    return found;
  }

  public draft(): QuestionDraft | null {
    return this.store().messageControlsOf(this.conversationId, this.messageId)?.draftOf(this.approvalId) ?? null;
  }
}
