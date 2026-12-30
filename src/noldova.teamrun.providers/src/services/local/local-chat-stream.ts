/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type JsonObject, JsonReader } from "@noldova/context.json";

import type { ILocalChatListener } from "../../interfaces/i-local-chat-listener.js";
import { LocalChatAnswer } from "../../models/local-chat-answer.js";
import type { LocalChatMessage } from "../../models/local-chat-message.js";
import type { LocalChatTool } from "../../models/local-chat-tool.js";
import type { LocalEndpoint } from "../../models/local-endpoint.js";
import { LocalToolCallDraft } from "../../models/local-tool-call-draft.js";
import { LocalHttpRequest } from "./local-http-request.js";
import { LocalResources } from "./local-resources.js";

export class LocalChatStream {
  private readonly listener: ILocalChatListener;
  private readonly status: number;
  private readonly calls: LocalToolCallDraft[] = [];
  private content: string = String.empty;
  private reasoning: string = String.empty;
  private finished: boolean = false;
  private isCut: boolean = false;
  private promptTokens: number | null = null;
  private completionTokens: number | null = null;

  private constructor(listener: ILocalChatListener, status: number) {
    this.listener = listener;
    this.status = status;
  }

  public static async sendAsync(endpoint: LocalEndpoint, model: string, messages: readonly LocalChatMessage[], tools: readonly LocalChatTool[],
    listener: ILocalChatListener, signal: AbortSignal, thinking: JsonObject, confirm: (() => Promise<void>) | null = null): Promise<LocalChatAnswer> {
    const body: JsonObject = {
      [LocalResources.modelField]: model,
      [LocalResources.messagesField]: messages.map(t => t.toJson()),
      [LocalResources.streamField]: true,
      [LocalResources.streamOptionsField]: { [LocalResources.includeUsageField]: true },
      ...tools.length === 0 ? {} : { [LocalResources.toolsField]: tools.map(t => t.toJson()) },
      ...thinking
    };
    const response = await LocalHttpRequest.sendAsync(`${endpoint.address}${LocalResources.chatPath}`, LocalResources.postMethod, endpoint.headers,
      JSON.stringify(body), signal, confirm);
    if (!response.ok || Object.isNull(response.body))
      throw new Error(LocalResources.formatAnswered(response.status, (await response.text()).slice(0, LocalResources.answeredLength)));
    const stream = new LocalChatStream(listener, response.status);
    const decoder = new TextDecoder();
    let buffer = String.empty;
    for await (const chunk of LocalChatStream.piecesOf(response.body)) {
      buffer += decoder.decode(chunk, { stream: true });
      let end = buffer.indexOf("\n");
      while (end >= 0) {
        stream.readLine(buffer.slice(0, end).trim());
        buffer = buffer.slice(end + 1);
        end = buffer.indexOf("\n");
      }
      if (buffer.length > LocalResources.maxLineLength)
        throw new Error(LocalResources.lineTooLong);
    }
    if (!stream.finished)
      throw new Error(LocalResources.answerCut);
    return stream.answer();
  }

  private readLine(line: string): void {
    if (!line.startsWith(LocalResources.dataPrefix))
      return;
    const data = line.slice(LocalResources.dataPrefix.length).trim();
    if (data === LocalResources.doneData) {
      this.finished = true;
      return;
    }
    const event = JsonReader.parse(data);
    if (event.hasField(LocalResources.errorField)) {
      const error = JSON.stringify(event.readValue(LocalResources.errorField));
      throw new Error(LocalResources.formatAnswered(this.status, error.slice(0, LocalResources.answeredLength)));
    }
    const usage = event.hasField(LocalResources.usageField) ? event.readNullableObject(LocalResources.usageField) : null;
    if (!Object.isNull(usage)) {
      this.promptTokens = LocalChatStream.countOf(usage, LocalResources.promptTokensField, this.promptTokens);
      this.completionTokens = LocalChatStream.countOf(usage, LocalResources.completionTokensField, this.completionTokens);
    }
    const choices = event.hasField(LocalResources.choicesField) ? event.readObjectArray(LocalResources.choicesField) : [];
    const [choice] = choices;
    const reason = Object.isUndefined(choice) ? String.empty : LocalChatStream.textOf(choice, LocalResources.finishReasonField);
    if (reason.length > 0) {
      this.finished = true;
      this.isCut = reason === LocalResources.lengthReason;
    }
    if (Object.isUndefined(choice) || !choice.hasField(LocalResources.deltaField))
      return;
    const delta = choice.readObject(LocalResources.deltaField);
    const text = LocalChatStream.textOf(delta, LocalResources.contentField);
    if (text.length > 0) {
      this.content += text;
      this.listener.onText(text);
    }
    const reasoned = LocalChatStream.textOf(delta, LocalResources.reasoningContentField);
    const thought = reasoned.length > 0 ? reasoned : LocalChatStream.textOf(delta, LocalResources.reasoningField);
    if (thought.length > 0) {
      this.reasoning += thought;
      this.listener.onReasoning(thought);
    }
    if (delta.hasField(LocalResources.toolCallsField) && Array.isArray(delta.readValue(LocalResources.toolCallsField)))
      for (const call of delta.readObjectArray(LocalResources.toolCallsField))
        this.readCall(call);
  }

  private readCall(call: JsonReader): void {
    const index = call.hasField(LocalResources.indexField) ? call.readInteger(LocalResources.indexField) : this.calls.length;
    if (index >= LocalResources.maxToolCalls)
      throw new Error(LocalResources.formatTooManyToolCalls(LocalResources.maxToolCalls));
    while (this.calls.length <= index)
      this.calls.push(new LocalToolCallDraft());
    const draft = this.calls[index];
    if (Object.isUndefined(draft))
      return;
    const id = LocalChatStream.textOf(call, LocalResources.idField);
    if (id.length > 0)
      draft.id = id;
    if (!call.hasField(LocalResources.functionField))
      return;
    const named = call.readObject(LocalResources.functionField);
    draft.name += LocalChatStream.textOf(named, LocalResources.nameField);
    draft.arguments += LocalChatStream.textOf(named, LocalResources.argumentsField);
  }

  private answer(): LocalChatAnswer {
    const calls = this.calls.map((t, index) => t.toCall(this.isCut && index === this.calls.length - 1)).filter(t => t.name.length > 0);
    return new LocalChatAnswer(this.content, this.reasoning, calls, this.promptTokens, this.completionTokens, this.isCut);
  }

  private static async *piecesOf(body: AsyncIterable<Uint8Array>): AsyncGenerator<Uint8Array> {
    try {
      yield* body;
    }
    catch (error) {
      throw new Error(LocalResources.answerCut, { cause: error });
    }
  }

  private static textOf(reader: JsonReader, field: string): string {
    if (!reader.hasField(field))
      return String.empty;
    const value = reader.readValue(field);
    return Object.isString(value) ? value : String.empty;
  }

  private static countOf(reader: JsonReader, field: string, before: number | null): number | null {
    if (!reader.hasField(field))
      return before;
    const value = reader.readValue(field);
    return typeof value === "number" ? value : before;
  }
}
