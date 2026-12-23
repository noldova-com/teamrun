/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { MessageDelivery, WaitingMessage } from "@noldova/teamrun.protocol";

import type { IComposerDraft } from "../interfaces/i-composer-draft";
import type { ComposerDraft } from "./composer-draft";
import type { ComposerFanOut } from "./composer-fan-out";

export class SendTarget {
  public readonly conversationId: string;
  public readonly responderId: string | null;
  public readonly delivery: MessageDelivery;
  public readonly fanOut: ComposerFanOut | null;
  public readonly editing: WaitingMessage | null;
  public readonly draft: IComposerDraft;
  public readonly typed: ComposerDraft;

  public constructor(conversationId: string, responderId: string | null, delivery: MessageDelivery, fanOut: ComposerFanOut | null, editing: WaitingMessage | null,
    draft: IComposerDraft, typed: ComposerDraft) {
    this.conversationId = conversationId;
    this.responderId = responderId;
    this.delivery = delivery;
    this.fanOut = fanOut;
    this.editing = editing;
    this.draft = draft;
    this.typed = typed;
  }
}
