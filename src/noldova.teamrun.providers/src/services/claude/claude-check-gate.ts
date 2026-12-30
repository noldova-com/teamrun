/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { randomUUID } from "node:crypto";

import type { HookJSONOutput, SDKSystemMessage } from "@anthropic-ai/claude-agent-sdk";

import "@noldova/context.core";
import { type ITimer, WorkCheckException } from "@noldova/teamrun.core";

import type { IClaudeQuery } from "../../interfaces/i-claude-query.js";
import { Resources } from "../../resources.js";
import type { ClaudeInput } from "./claude-input.js";
import { ClaudePrompt } from "./claude-prompt.js";

export class ClaudeCheckGate {
  private hasBlocked: boolean = false;

  public static blocked(reason: string): HookJSONOutput {
    return { decision: Resources.blockDecision, reason,
      hookSpecificOutput: { hookEventName: Resources.userPromptSubmitHookEvent, suppressOriginalPrompt: true } };
  }

  public block(): HookJSONOutput {
    this.hasBlocked = true;
    return ClaudeCheckGate.blocked(Resources.claudeCheckGateReason);
  }

  public async passAsync(input: ClaudeInput, query: IClaudeQuery, timer: ITimer, limit: number): Promise<void> {
    input.push(ClaudePrompt.of(Resources.claudeCheckGateQuestion, [], randomUUID()));
    const waiting = new AbortController();
    try {
      const start = await Promise.race([ClaudeCheckGate.readStartAsync(query), timer.delayAsync(limit, waiting.signal).then(() => null)]);
      if (Object.isNull(start) || !this.hasBlocked || !ClaudeCheckGate.isAsAsked(start))
        throw new WorkCheckException(Resources.claudeCheckNotAsAsked);
    }
    finally {
      waiting.abort();
    }
  }

  private static async readStartAsync(query: IClaudeQuery): Promise<SDKSystemMessage | null> {
    const messages = query[Symbol.asyncIterator]();
    let start: SDKSystemMessage | null = null;
    let turns: number | null = null;
    for (let next = await messages.next(); next.done !== true; next = await messages.next()) {
      const message = next.value;
      if (message.type === Resources.resultMessageType)
        turns = message.num_turns;
      if (message.type !== Resources.systemMessageType)
        continue;
      if (message.subtype === Resources.initSubtype)
        start = message;
      if (!Object.isNull(turns) && message.subtype === Resources.sessionStateChangedSubtype && message.state === Resources.idleSessionState)
        return turns === 0 ? start : null;
    }
    return null;
  }

  private static isAsAsked(start: SDKSystemMessage): boolean {
    return start.permissionMode === Resources.planPermissionMode && start.mcp_servers.length === 0
      && start.tools.toSorted().join() === Resources.claudeCheckingTools.toSorted().join();
  }
}
