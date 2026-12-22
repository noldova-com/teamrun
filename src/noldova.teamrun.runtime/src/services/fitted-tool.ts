/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type IToolHandler, type ToolCall, ToolContent, ToolContentKind, ToolResult } from "@noldova/desktop.runtime";

import { Resources } from "../resources.js";

export class FittedTool implements IToolHandler {
  private readonly tool: IToolHandler;

  public constructor(tool: IToolHandler) {
    this.tool = tool;
  }

  public async handleAsync(call: ToolCall): Promise<ToolResult> {
    const result = await this.tool.handleAsync(call);
    const kept: ToolContent[] = [];
    let left = Resources.toolAnswerBytes;
    for (const part of result.content.flatMap(t => FittedTool.partsOf(t))) {
      left -= Buffer.byteLength(JSON.stringify(part.toJson()));
      if (left < 0) {
        kept.push(ToolContent.fromText(Resources.toolAnswerCut, null));
        break;
      }
      kept.push(part);
    }
    return new ToolResult(kept, result.structured, result.requests);
  }

  private static partsOf(content: ToolContent): readonly ToolContent[] {
    const text = content.value;
    if (content.kind !== ToolContentKind.Text || Buffer.byteLength(text) <= Resources.toolTextBytes)
      return [content];
    const parts: ToolContent[] = [];
    let start = 0;
    while (start < text.length) {
      const end = FittedTool.endOf(text, start);
      parts.push(ToolContent.fromText(text.slice(start, end), content.origin));
      start = end;
    }
    return parts;
  }

  private static endOf(text: string, start: number): number {
    const end = start + Resources.toolTextPartLength;
    if (end >= text.length)
      return text.length;
    const line = text.lastIndexOf("\n", end - 1) + 1;
    if (line > start + Resources.toolTextPartLength / 2)
      return line;
    return text.codePointAt(end - 1) === text.charCodeAt(end - 1) ? end : end - 1;
  }
}
