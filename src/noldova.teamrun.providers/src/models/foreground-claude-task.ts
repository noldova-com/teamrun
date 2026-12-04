/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SDKTaskStartedMessage } from "@anthropic-ai/claude-agent-sdk";

import type { ITurnListener } from "@noldova/teamrun.core";

export class ForegroundClaudeTask {
  public readonly message: SDKTaskStartedMessage;
  public readonly listener: ITurnListener;

  public constructor(message: SDKTaskStartedMessage, listener: ITurnListener) {
    this.message = message;
    this.listener = listener;
  }
}
