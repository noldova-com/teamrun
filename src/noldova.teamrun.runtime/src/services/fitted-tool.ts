/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type IToolHandler, type ToolCall, ToolContent, ToolContentKind, ToolResult } from "@noldova/desktop.runtime";
import { Resources as ProtocolResources } from "@noldova/teamrun.protocol";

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
    for (const part of FittedTool.groupsOf(result.content).flatMap(t => FittedTool.isLong(t) ? FittedTool.cut(t) : t)) {
      left -= Buffer.byteLength(JSON.stringify(part.toJson()));
      if (left < 0) {
        kept.push(ToolContent.fromText(Resources.toolAnswerCut, null));
        break;
      }
      kept.push(part);
    }
    return new ToolResult(kept, result.structured, result.requests);
  }

  public static join(content: readonly ToolContent[]): readonly ToolContent[] {
    return FittedTool.groupsOf(content).flatMap(t => FittedTool.isLong(t) ? [FittedTool.textOf(t, String.empty)] : t);
  }

  private static groupsOf(content: readonly ToolContent[]): readonly (readonly ToolContent[])[] {
    const groups: ToolContent[][] = [];
    let group: ToolContent[] = [];
    content.forEach((part, index) => {
      if (index === 0 || !group.every(t => t.kind === ToolContentKind.Text && part.kind === ToolContentKind.Text && t.origin === part.origin)) {
        group = [];
        groups.push(group);
      }
      group.push(part);
    });
    return groups;
  }

  private static isLong(group: readonly ToolContent[]): boolean {
    return group.every(t => t.kind === ToolContentKind.Text) && group.reduce((sum, t) => sum + Buffer.byteLength(t.value), 0) > Resources.toolTextBytes;
  }

  private static textOf(group: readonly ToolContent[], separator: string): ToolContent {
    return ToolContent.fromText(group.map(t => t.value).join(separator), group.map(t => t.origin).find(t => !Object.isNull(t)) ?? null);
  }

  private static cut(group: readonly ToolContent[]): readonly ToolContent[] {
    const { value: text, origin } = FittedTool.textOf(group, ProtocolResources.lineSeparator);
    const parts: ToolContent[] = [];
    let start = 0;
    while (start < text.length) {
      const end = FittedTool.endOf(text, start);
      parts.push(ToolContent.fromText(text.slice(start, end), origin));
      start = end;
    }
    return parts;
  }

  private static endOf(text: string, start: number): number {
    const end = start + Resources.toolTextPartLength;
    if (end >= text.length)
      return text.length;
    const line = text.lastIndexOf(ProtocolResources.lineSeparator, end - 1) + 1;
    if (line > start + Resources.toolTextPartLength / 2)
      return line;
    return text.codePointAt(end - 1) === text.charCodeAt(end - 1) ? end : end - 1;
  }
}
