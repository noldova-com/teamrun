/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Chat, Message } from "@noldova/teamrun.protocol";

export class RewoundChat {
  public readonly removed: readonly Message[];
  public readonly chat: Chat;
  public readonly isForked: boolean;

  public constructor(removed: readonly Message[], chat: Chat, isForked: boolean) {
    this.removed = removed;
    this.chat = chat;
    this.isForked = isForked;
  }
}
