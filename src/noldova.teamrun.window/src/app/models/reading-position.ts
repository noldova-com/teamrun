/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { Message } from "@noldova/teamrun.protocol";

export class ReadingPosition {
  public readonly messageId: string;
  public readonly sequence: number;
  public readonly distance: number;
  public readonly isFollowing: boolean;

  public constructor(messageId: string, sequence: number, distance: number, isFollowing: boolean = false) {
    this.messageId = messageId;
    this.sequence = sequence;
    this.distance = distance;
    this.isFollowing = isFollowing;
  }

  public placed(messages: readonly Message[]): ReadingPosition {
    const message = messages.find(t => t.id === this.messageId);
    return Object.isUndefined(message) ? this : new ReadingPosition(this.messageId, message.sequence, this.distance, this.isFollowing);
  }
}
