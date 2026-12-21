/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Message } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";
import { MessageFacts } from "./message-facts.js";
import { OpenReplyStep } from "./open-reply-step.js";

export class SavedReply {
  public readonly message: Message;
  private readonly facts: MessageFacts;
  private readonly header: string;
  private isStored: boolean = false;

  public constructor(message: Message) {
    this.message = message;
    this.facts = new MessageFacts(message);
    this.header = JSON.stringify(message.withDetails([], message.hasEarlierDetails).toJson());
  }

  public markStored(): void {
    this.isStored = true;
  }

  public tellsSameAs(next: SavedReply): boolean {
    return this.isStored && this.facts.isOpen && next.facts.isOpen && JSON.stringify(this.facts.values) === JSON.stringify(next.facts.values);
  }

  public stepTo(next: SavedReply, updatedAt: string): OpenReplyStep | null {
    const before = this.message.details;
    const after = next.message.details;
    if (!this.isStored || this.message.status !== next.message.status || after.length < before.length || after.length > before.length + 1)
      return null;
    const position = after.findIndex((t, index) => t !== before[index]);
    const changed = after[position];
    if (Object.isUndefined(changed))
      return new OpenReplyStep(next.message.id, Resources.headerPosition, next.header, updatedAt);
    if (this.header !== next.header || after.some((t, index) => index > position && t !== before[index]))
      return null;
    return new OpenReplyStep(next.message.id, position, JSON.stringify(changed.toJson()), updatedAt);
  }
}
