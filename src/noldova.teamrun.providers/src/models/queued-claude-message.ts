/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SDKUserMessage } from "@anthropic-ai/claude-agent-sdk";

export class QueuedClaudeMessage {
  public readonly message: SDKUserMessage;
  public readonly onWritten: () => void;

  public constructor(message: SDKUserMessage, onWritten: () => void) {
    this.message = message;
    this.onWritten = onWritten;
  }
}
