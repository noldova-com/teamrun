/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { LocalToolCall } from "./local-tool-call.js";

export class LocalChatAnswer {
  public readonly content: string;
  public readonly reasoning: string;
  public readonly toolCalls: readonly LocalToolCall[];
  public readonly promptTokens: number | null;
  public readonly completionTokens: number | null;

  public constructor(content: string, reasoning: string, toolCalls: readonly LocalToolCall[], promptTokens: number | null, completionTokens: number | null) {
    this.content = content;
    this.reasoning = reasoning;
    this.toolCalls = [...toolCalls];
    this.promptTokens = promptTokens;
    this.completionTokens = completionTokens;
  }

  public withCalls(content: string, toolCalls: readonly LocalToolCall[]): LocalChatAnswer {
    return new LocalChatAnswer(content, this.reasoning, toolCalls, this.promptTokens, this.completionTokens);
  }
}
