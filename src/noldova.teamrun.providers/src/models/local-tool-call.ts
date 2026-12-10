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

export class LocalToolCall {
  public readonly id: string;
  public readonly name: string;
  public readonly arguments: string;

  public constructor(id: string, name: string, args: string) {
    this.id = id;
    this.name = name;
    this.arguments = args;
  }

  public get input(): JsonObject {
    if (this.arguments.trim().length === 0)
      return {};
    try {
      return JsonReader.parse(this.arguments).toJson();
    }
    catch {
      return {};
    }
  }

  public static fromJson(reader: JsonReader): LocalToolCall {
    const call = reader.readObject(LocalResources.functionField);
    const id = reader.readString(LocalResources.idField);
    return new LocalToolCall(id, call.readString(LocalResources.nameField), call.readString(LocalResources.argumentsField));
  }

  public toJson(): JsonObject {
    return {
      [LocalResources.idField]: this.id,
      [LocalResources.typeField]: LocalResources.functionType,
      [LocalResources.functionField]: { [LocalResources.nameField]: this.name, [LocalResources.argumentsField]: this.arguments }
    };
  }
}
