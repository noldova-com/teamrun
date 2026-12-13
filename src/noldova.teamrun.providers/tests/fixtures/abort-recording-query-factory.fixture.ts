/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Options, SDKUserMessage } from "@anthropic-ai/claude-agent-sdk";
import { AgentSdkQueryFactory, type IClaudeQuery, type ProcessOrigin, type ProcessSecret } from "@noldova/teamrun.providers";

export class AbortRecordingQueryFactory extends AgentSdkQueryFactory {
  public readonly aborts: (AbortSignal | undefined)[] = [];

  public override start(prompt: string | AsyncIterable<SDKUserMessage>, options: Options, origin: ProcessOrigin, secret: ProcessSecret | null): IClaudeQuery {
    this.aborts.push(options.abortController?.signal);
    return super.start(prompt, options, origin, secret);
  }
}
