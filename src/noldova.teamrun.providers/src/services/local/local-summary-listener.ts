/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ITurnListener } from "@noldova/teamrun.core";

import type { ILocalChatListener } from "../../interfaces/i-local-chat-listener.js";

export class LocalSummaryListener implements ILocalChatListener {
  private readonly listener: ITurnListener;

  public constructor(listener: ITurnListener) {
    this.listener = listener;
  }

  public onText(): void {
    this.listener.onThinking();
  }

  public onReasoning(): void {
    this.listener.onThinking();
  }
}
