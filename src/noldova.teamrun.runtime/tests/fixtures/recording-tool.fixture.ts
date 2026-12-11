/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject } from "@noldova/context.json";
import { type IToolHandler, type ToolCall, ToolContent, type ToolFailure, ToolFailureException, ToolResult } from "@noldova/desktop.runtime";

export class RecordingTool implements IToolHandler {
  private readonly answer: (call: ToolCall) => Promise<ToolResult>;
  public readonly calls: ToolCall[];

  public constructor(answer: (call: ToolCall) => Promise<ToolResult>, calls: ToolCall[] = []) {
    this.answer = answer;
    this.calls = calls;
  }

  public static answering(content: readonly ToolContent[], structured: JsonObject | null = null): RecordingTool {
    return new RecordingTool(() => Promise.resolve(new ToolResult(content, structured)));
  }

  public static saying(text: string, calls: ToolCall[] = []): RecordingTool {
    return new RecordingTool(() => Promise.resolve(new ToolResult([ToolContent.fromText(text, null)])), calls);
  }

  public static refusing(failure: ToolFailure): RecordingTool {
    return new RecordingTool(() => Promise.reject(new ToolFailureException(failure)));
  }

  public static inTurn(answers: readonly (ToolResult | ToolFailure)[]): RecordingTool {
    const calls: ToolCall[] = [];
    return new RecordingTool(() => RecordingTool.answerOf(answers[calls.length - 1]), calls);
  }

  private static answerOf(answer: ToolResult | ToolFailure | undefined): Promise<ToolResult> {
    if (Object.isUndefined(answer))
      return Promise.resolve(new ToolResult([]));
    return answer instanceof ToolResult ? Promise.resolve(answer) : Promise.reject(new ToolFailureException(answer));
  }

  public handleAsync(call: ToolCall): Promise<ToolResult> {
    this.calls.push(call);

    return this.answer(call);
  }
}
