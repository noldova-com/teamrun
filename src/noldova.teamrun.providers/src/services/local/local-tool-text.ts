/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { LocalChatTool, LocalToolCall } from "./local-chat-stream.js";

export class LocalToolText {
  public static readonly openTag: string = "<tool_call>";
  private static readonly blocks: RegExp = /<tool_call>([\s\S]*?)(?:<\/tool_call>|$)/gu;
  private static readonly functionTag: RegExp = /<function=([^>\s]+)>([\s\S]*?)(?:<\/function>|$)/u;
  private static readonly parameterTags: RegExp = /<parameter=([^>\s]+)>([\s\S]*?)<\/parameter>/gu;
  private static readonly parseFailure: RegExp = /does not match the expected [\w-]+ format|Failed to parse tool call/iu;

  public static isParseFailure(error: unknown): boolean {
    return LocalToolText.parseFailure.test(error instanceof Error ? error.message : String(error));
  }

  public static promptOf(tools: readonly LocalChatTool[]): string {
    const listed = tools.map(t => `- ${t.function.name}: ${t.function.description}\n  parameters: ${JSON.stringify(t.function.parameters)}`).join("\n");
    return ["# Tools", "", "You can call these tools. To call one, write a block exactly like this and then stop:", "",
      "<tool_call>", "{\"name\": \"<tool name>\", \"arguments\": {<the arguments as JSON>}}", "</tool_call>", "",
      "Write one block per call. You get each tool's result in the next message.", "", listed].join("\n");
  }

  public static parse(content: string): { readonly text: string; readonly calls: readonly LocalToolCall[] } {
    const calls: LocalToolCall[] = [];
    for (const match of content.matchAll(LocalToolText.blocks)) {
      const call = LocalToolText.callOf((match[1] ?? "").trim(), calls.length);
      if (!Object.isNull(call))
        calls.push(call);
    }
    const start = content.indexOf(LocalToolText.openTag);
    return { text: (start < 0 ? content : content.slice(0, start)).trim(), calls };
  }

  private static callOf(body: string, index: number): LocalToolCall | null {
    const id = `call_text_${String(index)}_${Date.now().toString(36)}`;
    if (body.startsWith("{"))
      try {
        const parsed: unknown = JSON.parse(body);
        const name: unknown = Object.isNullOrUndefined(parsed) || typeof parsed !== "object" ? null : Reflect.get(parsed, "name");
        const args: unknown = Object.isNullOrUndefined(parsed) || typeof parsed !== "object" ? null : Reflect.get(parsed, "arguments");
        return Object.isString(name) ? { id, name, arguments: Object.isString(args) ? args : JSON.stringify(args ?? {}) } : null;
      }
      catch {
        return null;
      }
    const fn = LocalToolText.functionTag.exec(body);
    if (Object.isNull(fn) || Object.isUndefined(fn[1]))
      return null;
    const args: Record<string, unknown> = {};
    for (const parameter of (fn[2] ?? "").matchAll(LocalToolText.parameterTags)) {
      const value = (parameter[2] ?? "").replace(/^\n/u, "").replace(/\n$/u, "");
      try {
        args[parameter[1] ?? ""] = JSON.parse(value);
      }
      catch {
        args[parameter[1] ?? ""] = value;
      }
    }
    return { id, name: fn[1], arguments: JSON.stringify(args) };
  }
}
