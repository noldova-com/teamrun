/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { LocalChatMessage } from "./local-chat-message.js";

export class LocalSavedSession {
  public readonly history: readonly LocalChatMessage[];
  public readonly lostReason: string | null;

  public constructor(history: readonly LocalChatMessage[], lostReason: string | null) {
    this.history = [...history];
    this.lostReason = lostReason;
  }
}
