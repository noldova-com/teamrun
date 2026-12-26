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
  private readonly header: string;
  private isStored: boolean = false;

  public constructor(message: Message) {
    this.message = message;
    this.header = JSON.stringify(message.withDetails([], message.hasEarlierDetails).toJson());
  }

  public markStored(): void {
    this.isStored = true;
  }

  public holds(message: Message): boolean {
    return this.isStored && this.message === message;
  }

  public savesStepAlone(next: SavedReply, step: OpenReplyStep): boolean {
    const changed = next.message.details[step.position];
    return MessageFacts.isOpenStatus(next.message.status)
      || !Object.isUndefined(changed) && MessageFacts.isPlain(changed) && this.tellsSameAs(next, step);
  }

  public tellsSameAs(next: SavedReply, step: OpenReplyStep): boolean {
    const changed = next.message.details[step.position];
    return !Object.isUndefined(changed) && MessageFacts.tellsSame(this.message.details[step.position], changed);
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
