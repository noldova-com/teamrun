/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Conversation, Message } from "@noldova/teamrun.protocol";

export class RewoundChat {
  public readonly removed: readonly Message[];
  public readonly conversation: Conversation;
  public readonly isForked: boolean;

  public constructor(removed: readonly Message[], conversation: Conversation, isForked: boolean) {
    this.removed = removed;
    this.conversation = conversation;
    this.isForked = isForked;
  }
}
