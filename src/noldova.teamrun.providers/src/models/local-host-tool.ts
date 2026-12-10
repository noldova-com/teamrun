/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type JsonObject, JsonReader, type JsonValue } from "@noldova/context.json";

import { LocalResources } from "../services/local/local-resources.js";
import { LocalChatTool } from "./local-chat-tool.js";

export class LocalHostTool {
  public readonly tool: LocalChatTool;
  public readonly readOnly: boolean;

  private constructor(tool: LocalChatTool, readOnly: boolean) {
    this.tool = tool;
    this.readOnly = readOnly;
  }

  public get name(): string {
    return this.tool.name;
  }

  public static fromJson(value: JsonObject): LocalHostTool {
    const reader = JsonReader.fromValue(value);
    const description = reader.hasField(LocalResources.descriptionField) ? reader.readValue(LocalResources.descriptionField) : null;
    const schema = reader.hasField(LocalResources.inputSchemaField) ? reader.readValue(LocalResources.inputSchemaField) : null;
    const parameters: JsonValue = Object.isNull(schema) ? { [LocalResources.typeField]: LocalResources.objectType, properties: {} } : schema;
    const annotations = reader.hasField(LocalResources.annotationsField) ? reader.readValue(LocalResources.annotationsField) : null;
    const tool = new LocalChatTool(reader.readString(LocalResources.nameField), Object.isString(description) ? description : String.empty, parameters);
    return new LocalHostTool(tool, LocalHostTool.isReadOnly(annotations));
  }

  private static isReadOnly(annotations: JsonValue): boolean {
    if (Object.isNull(annotations) || typeof annotations !== "object" || Array.isArray(annotations))
      return false;
    const reader = JsonReader.fromValue(annotations);
    return reader.hasField(LocalResources.readOnlyHintField) && reader.readValue(LocalResources.readOnlyHintField) === true;
  }
}
