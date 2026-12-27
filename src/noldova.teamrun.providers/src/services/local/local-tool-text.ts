/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonReader, type JsonValue } from "@noldova/context.json";

import { LocalChatMessage } from "../../models/local-chat-message.js";
import type { LocalChatTool } from "../../models/local-chat-tool.js";
import { LocalToolCall } from "../../models/local-tool-call.js";
import { LocalToolTextReply } from "../../models/local-tool-text-reply.js";
import { FailureDescriber } from "../failure-describer.js";
import { LocalResources } from "./local-resources.js";

export class LocalToolText {
  public static readonly openTag: string = "<tool_call>";
  public static readonly closeTag: string = "</tool_call>";
  private static readonly blocks: RegExp = /<tool_call>([\s\S]*?)(?:<\/tool_call>|$)/gu;
  private static readonly functionTag: RegExp = /<function=([^>\s]+)>([\s\S]*?)(<\/function>|$)/u;
  private static readonly parameterStart: string = "<parameter=";
  private static readonly cutName: RegExp = /^\{\s*"name"\s*:\s*"([^"]+)"/u;
  private static readonly parameterTags: RegExp = /<parameter=([^>\s]+)>((?:(?!<parameter=[^>\s]+>)[\s\S])*?)<\/parameter>/gu;
  private static readonly parseFailure: RegExp = /does not match the expected [\w-]+ format|Failed to parse tool call/iu;
  private static readonly edgeNewlines: RegExp = /^\n|\n$/gu;

  public static isParseFailure(error: unknown): boolean {
    return LocalToolText.parseFailure.test(FailureDescriber.describe(error));
  }

  public static promptOf(tools: readonly LocalChatTool[]): string {
    const listed = tools.map(t => `- ${t.name}: ${t.description}\n  parameters: ${JSON.stringify(t.parameters)}`).join("\n");
    return ["# Tools", "", "You can call these tools. To call one, write a block exactly like this and then stop:", "",
      "<tool_call>", "{\"name\": \"<tool name>\", \"arguments\": {<the arguments as JSON>}}", "</tool_call>", "",
      "Write one block per call. You get each tool's result in the next message.", "", listed].join("\n");
  }

  public static withPrompt(history: readonly LocalChatMessage[], tools: readonly LocalChatTool[]): LocalChatMessage[] {
    const text = LocalToolText.promptOf(tools);
    const rest = history.map(t => LocalToolText.asText(t));
    const [first] = history;
    if (!Object.isUndefined(first) && first.role === LocalResources.systemRole)
      return [LocalChatMessage.system(`${first.plainText}\n\n${text}`), ...rest.slice(1)];
    return [LocalChatMessage.system(text), ...rest];
  }

  public static parse(content: string, isCut: boolean): LocalToolTextReply {
    const calls: LocalToolCall[] = [];
    for (const match of content.matchAll(LocalToolText.blocks)) {
      const call = LocalToolText.callOf(String(match[1]).trim(), calls.length, isCut && !match[0].endsWith(LocalToolText.closeTag));
      if (!Object.isNull(call))
        calls.push(call);
    }
    const start = content.indexOf(LocalToolText.openTag);
    return new LocalToolTextReply((start < 0 ? content : content.slice(0, start)).trim(), calls);
  }

  private static asText(message: LocalChatMessage): LocalChatMessage {
    if (message.role === LocalResources.toolRole)
      return LocalChatMessage.user(LocalResources.formatToolResult(Object.isNull(message.toolCallId) ? LocalResources.unnamedTool : message.toolCallId,
        message.plainText));
    if (message.role !== LocalResources.assistantRole || message.toolCalls.length === 0)
      return message;
    const blocks = message.toolCalls.map(t => [LocalToolText.openTag, JSON.stringify({ name: t.name, arguments: t.input }), LocalToolText.closeTag].join("\n"));
    return LocalChatMessage.assistant([message.plainText, ...blocks].join("\n"), []);
  }

  private static callOf(body: string, index: number, isCut: boolean): LocalToolCall | null {
    const id = `call_text_${String(index)}_${Date.now().toString(36)}`;
    if (body.startsWith("{"))
      return LocalToolText.jsonCallOf(id, body) ?? (isCut ? LocalToolText.cutCallOf(id, body) : null);
    const fn = LocalToolText.functionTag.exec(body);
    if (Object.isNull(fn))
      return null;
    const name = String(fn[1]);
    const parameters = String(fn[2]);
    const isUnfinished = isCut && String(fn[3]).length === 0
      || parameters.replace(LocalToolText.parameterTags, String.empty).includes(LocalToolText.parameterStart);
    if (isUnfinished)
      return new LocalToolCall(id, name, LocalResources.cutArguments);
    const args = new Map<string, JsonValue>();
    for (const [, key, raw] of parameters.matchAll(LocalToolText.parameterTags))
      if (!Object.isUndefined(key) && !Object.isUndefined(raw))
        args.set(key, LocalToolText.valueOf(raw.replace(LocalToolText.edgeNewlines, String.empty)));
    return new LocalToolCall(id, name, JSON.stringify(Object.fromEntries(args)));
  }

  private static cutCallOf(id: string, body: string): LocalToolCall | null {
    const name = LocalToolText.cutName.exec(body)?.[1];
    return Object.isUndefined(name) ? null : new LocalToolCall(id, name, LocalResources.cutArguments);
  }

  private static jsonCallOf(id: string, body: string): LocalToolCall | null {
    try {
      const reader = JsonReader.parse(body);
      if (!reader.hasField(LocalResources.nameField))
        return null;
      const name = reader.readValue(LocalResources.nameField);
      if (!Object.isString(name))
        return null;
      const args = reader.hasField(LocalResources.argumentsField) ? reader.readValue(LocalResources.argumentsField) : {};
      return new LocalToolCall(id, name, Object.isString(args) ? args : JSON.stringify(Object.isNull(args) ? {} : args));
    }
    catch {
      return null;
    }
  }

  private static valueOf(text: string): JsonValue {
    try {
      return JsonReader.parseValue(text);
    }
    catch {
      return text;
    }
  }
}
