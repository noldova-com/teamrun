/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { randomUUID } from "node:crypto";

import type { SDKSystemMessage } from "@anthropic-ai/claude-agent-sdk";

import "@noldova/context.core";
import { type ITimer, WorkCheckException } from "@noldova/teamrun.core";

import type { IClaudeQuery } from "../../interfaces/i-claude-query.js";
import { Resources } from "../../resources.js";
import type { ClaudeInput } from "./claude-input.js";
import { ClaudePrompt } from "./claude-prompt.js";

export class ClaudeCheckGate {
  public static async passAsync(input: ClaudeInput, query: IClaudeQuery, timer: ITimer, limit: number): Promise<void> {
    input.push(ClaudePrompt.of(Resources.claudeCheckGateQuestion, [], randomUUID()));
    const waiting = new AbortController();
    try {
      const start = await Promise.race([ClaudeCheckGate.readStartAsync(query), timer.delayAsync(limit, waiting.signal).then(() => null)]);
      if (Object.isNull(start) || !ClaudeCheckGate.isAsAsked(start))
        throw new WorkCheckException(Resources.claudeCheckNotAsAsked);
    }
    finally {
      waiting.abort();
    }
  }

  private static async readStartAsync(query: IClaudeQuery): Promise<SDKSystemMessage | null> {
    const messages = query[Symbol.asyncIterator]();
    let start: SDKSystemMessage | null = null;
    let hasEnded = false;
    for (let next = await messages.next(); next.done !== true; next = await messages.next()) {
      const message = next.value;
      if (message.type === Resources.resultMessageType)
        hasEnded = true;
      if (message.type !== Resources.systemMessageType)
        continue;
      if (message.subtype === Resources.initSubtype)
        start = message;
      if (hasEnded && message.subtype === Resources.sessionStateChangedSubtype && message.state === Resources.idleSessionState)
        return start;
    }
    return null;
  }

  private static isAsAsked(start: SDKSystemMessage): boolean {
    return start.permissionMode === Resources.planPermissionMode && start.mcp_servers.length === 0
      && start.tools.toSorted().join() === Resources.claudeCheckingTools.toSorted().join();
  }
}
