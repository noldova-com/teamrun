/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { LocalResources } from "./local-resources.js";

export interface LocalToolCall {
  readonly id: string;
  readonly name: string;
  readonly arguments: string;
}

export type LocalContentPart = { readonly type: "text"; readonly text: string } | { readonly type: "image_url"; readonly image_url: { readonly url: string } };

export interface LocalChatMessage {
  readonly role: "system" | "user" | "assistant" | "tool";
  readonly content: string | readonly LocalContentPart[] | null;
  readonly tool_calls?: readonly { readonly id: string; readonly type: "function"; readonly function: { readonly name: string; readonly arguments: string } }[];
  readonly tool_call_id?: string;
}

export interface LocalChatTool {
  readonly type: "function";
  readonly function: { readonly name: string; readonly description: string; readonly parameters: unknown };
}

export interface LocalChatAnswer {
  readonly content: string;
  readonly reasoning: string;
  readonly toolCalls: readonly LocalToolCall[];
  readonly promptTokens: number | null;
  readonly completionTokens: number | null;
  readonly timings: unknown;
}

export interface ILocalChatListener {
  onText(delta: string): void;
  onReasoning(delta: string): void;
}

export class LocalChatStream {
  public static async sendAsync(address: string, key: string | null, model: string, messages: readonly LocalChatMessage[], tools: readonly LocalChatTool[],
    listener: ILocalChatListener, signal: AbortSignal, thinking: boolean | null = null, maxTokens: number | null = null): Promise<LocalChatAnswer> {
    const response = await fetch(`${address}${LocalResources.chatPath}`, {
      method: "POST",
      headers: { "content-type": "application/json", ...Object.isNull(key) ? {} : { authorization: `Bearer ${key}` } },
      body: JSON.stringify({ model, messages, stream: true, stream_options: { include_usage: true }, ...tools.length === 0 ? {} : { tools },
        ...LocalChatStream.thinkingOf(model, thinking),
        ...Object.isNull(maxTokens) ? {} : { max_tokens: maxTokens } }),
      signal
    });
    if (!response.ok || Object.isNull(response.body))
      throw new Error(LocalResources.formatAnswered(response.status, (await response.text()).slice(0, 600)));
    let content = "";
    let reasoning = "";
    let promptTokens: number | null = null;
    let completionTokens: number | null = null;
    let timings: unknown = null;
    const calls: { id: string; name: string; arguments: string }[] = [];
    const decoder = new TextDecoder();
    let buffer = "";
    for await (const chunk of response.body) {
      buffer += decoder.decode(chunk, { stream: true });
      let end = buffer.indexOf("\n");
      while (end >= 0) {
        const line = buffer.slice(0, end).trim();
        buffer = buffer.slice(end + 1);
        end = buffer.indexOf("\n");
        if (!line.startsWith(LocalResources.dataPrefix))
          continue;
        const data = line.slice(LocalResources.dataPrefix.length).trim();
        if (data === LocalResources.doneData)
          continue;
        const event: unknown = JSON.parse(data);
        const usage = LocalChatStream.field(event, "usage");
        const prompt = LocalChatStream.field(usage, "prompt_tokens");
        const completion = LocalChatStream.field(usage, "completion_tokens");
        if (typeof prompt === "number")
          promptTokens = prompt;
        if (typeof completion === "number")
          completionTokens = completion;
        timings = LocalChatStream.field(event, "timings") ?? timings;
        const error = LocalChatStream.field(event, "error");
        if (!Object.isNullOrUndefined(error))
          throw new Error(LocalResources.formatAnswered(response.status, JSON.stringify(error).slice(0, 600)));
        const choices = LocalChatStream.field(event, "choices");
        const delta = Array.isArray(choices) ? LocalChatStream.field(choices[0], "delta") : null;
        const text = LocalChatStream.field(delta, "content");
        if (Object.isString(text) && text.length > 0) {
          content += text;
          listener.onText(text);
        }
        const thought = LocalChatStream.field(delta, "reasoning_content") ?? LocalChatStream.field(delta, "reasoning");
        if (Object.isString(thought) && thought.length > 0) {
          reasoning += thought;
          listener.onReasoning(thought);
        }
        const toolCalls = LocalChatStream.field(delta, "tool_calls");
        if (Array.isArray(toolCalls))
          for (const call of toolCalls) {
            const indexed = LocalChatStream.field(call, "index");
            const index = typeof indexed === "number" ? indexed : calls.length;
            while (calls.length <= index)
              calls.push({ id: "", name: "", arguments: "" });
            const current = calls[index];
            if (Object.isUndefined(current))
              continue;
            const id = LocalChatStream.field(call, "id");
            const fn = LocalChatStream.field(call, "function");
            const name = LocalChatStream.field(fn, "name");
            const args = LocalChatStream.field(fn, "arguments");
            if (Object.isString(id) && id.length > 0)
              current.id = id;
            if (Object.isString(name))
              current.name += name;
            if (Object.isString(args))
              current.arguments += args;
          }
      }
    }
    return {
      content,
      reasoning,
      toolCalls: calls.filter(t => t.name.length > 0).map((t, index) => ({ ...t, id: t.id.length > 0 ? t.id : `call_${String(index)}` })),
      promptTokens,
      completionTokens,
      timings
    };
  }

  private static thinkingOf(model: string, thinking: boolean | null): object {
    if (Object.isNull(thinking))
      return {};
    return LocalResources.effortModels.test(model) ? { reasoning_effort: thinking ? "medium" : "low" } : { chat_template_kwargs: { enable_thinking: thinking } };
  }

  private static field(value: unknown, name: string): unknown {
    return Object.isNullOrUndefined(value) || typeof value !== "object" ? null : Reflect.get(value, name);
  }
}
