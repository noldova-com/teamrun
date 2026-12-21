/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type JsonObject, JsonReader } from "@noldova/context.json";

import { LocalResources } from "../services/local/local-resources.js";
import { LocalContentPart } from "./local-content-part.js";
import { LocalToolCall } from "./local-tool-call.js";

export class LocalChatMessage {
  public readonly role: string;
  public readonly text: string | null;
  public readonly parts: readonly LocalContentPart[];
  public readonly toolCalls: readonly LocalToolCall[];
  public readonly toolCallId: string | null;
  public readonly turnId: string | null;
  public readonly summaryStart: number | null;
  public readonly files: readonly string[];

  public constructor(role: string, text: string | null, parts: readonly LocalContentPart[] = [], toolCalls: readonly LocalToolCall[] = [],
    toolCallId: string | null = null, turnId: string | null = null, summaryStart: number | null = null, files: readonly string[] = []) {
    this.role = role;
    this.text = text;
    this.parts = [...parts];
    this.toolCalls = [...toolCalls];
    this.toolCallId = toolCallId;
    this.turnId = turnId;
    this.summaryStart = summaryStart;
    this.files = [...files];
  }

  public static system(text: string, summaryStart: number | null = null, files: readonly string[] = []): LocalChatMessage {
    return new LocalChatMessage(LocalResources.systemRole, text, [], [], null, null, summaryStart, files);
  }

  public static user(text: string, images: readonly LocalContentPart[] = [], turnId: string | null = null,
    files: readonly string[] = []): LocalChatMessage {
    return images.length === 0 ? new LocalChatMessage(LocalResources.userRole, text, [], [], null, turnId, null, files)
      : new LocalChatMessage(LocalResources.userRole, null, [LocalContentPart.ofText(text), ...images], [], null, turnId, null, files);
  }

  public static assistant(text: string, toolCalls: readonly LocalToolCall[]): LocalChatMessage {
    return new LocalChatMessage(LocalResources.assistantRole, text, [], toolCalls);
  }

  public static tool(toolCallId: string, output: string): LocalChatMessage {
    return new LocalChatMessage(LocalResources.toolRole, output, [], [], toolCallId);
  }

  public static fromJson(value: unknown): LocalChatMessage {
    const reader = JsonReader.fromValue(value);
    const content = reader.hasField(LocalResources.contentField) ? reader.readValue(LocalResources.contentField) : null;
    const parts = Array.isArray(content) ? reader.readObjectArray(LocalResources.contentField).map(t => LocalContentPart.fromJson(t)) : [];
    const listed = reader.hasField(LocalResources.toolCallsField) ? reader.readObjectArray(LocalResources.toolCallsField) : [];
    const calls = listed.map(t => LocalToolCall.fromJson(t));
    return new LocalChatMessage(reader.readString(LocalResources.roleField), Object.isString(content) ? content : null, parts, calls,
      reader.hasField(LocalResources.toolCallIdField) ? reader.readString(LocalResources.toolCallIdField) : null,
      reader.hasField(LocalResources.turnIdField) ? reader.readString(LocalResources.turnIdField) : null,
      reader.hasField(LocalResources.summaryStartField) ? reader.readInteger(LocalResources.summaryStartField) : null,
      reader.hasField(LocalResources.filesField) ? reader.readStringArray(LocalResources.filesField) : []);
  }

  public get plainText(): string {
    return Object.isNull(this.text) ? this.parts.map(t => Object.isNull(t.text) ? String.empty : t.text).join(String.empty) : this.text;
  }

  public get estimatedTokens(): number {
    const images = this.parts.filter(t => !Object.isNull(t.imageUrl));
    const seen = images.length === 0 ? this : new LocalChatMessage(this.role, this.plainText, [], this.toolCalls, this.toolCallId);
    return Math.ceil(JSON.stringify(seen.toJson()).length / LocalResources.charactersPerToken) + images.length * LocalResources.imageTokens;
  }

  public toJson(): JsonObject {
    return {
      [LocalResources.roleField]: this.role,
      [LocalResources.contentField]: this.parts.length > 0 ? this.parts.map(t => t.toJson()) : this.text,
      ...this.toolCalls.length === 0 ? {} : { [LocalResources.toolCallsField]: this.toolCalls.map(t => t.toJson()) },
      ...Object.isNull(this.toolCallId) ? {} : { [LocalResources.toolCallIdField]: this.toolCallId }
    };
  }

  public toStoredJson(): JsonObject {
    return {
      ...this.toJson(),
      ...Object.isNull(this.turnId) ? {} : { [LocalResources.turnIdField]: this.turnId },
      ...Object.isNull(this.summaryStart) ? {} : { [LocalResources.summaryStartField]: this.summaryStart },
      ...this.files.length === 0 ? {} : { [LocalResources.filesField]: [...this.files] }
    };
  }
}
